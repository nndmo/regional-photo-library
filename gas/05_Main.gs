/**
 * 地域フォトライブラリー 管理メニューおよび実行エントリポイント
 */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('フォトライブラリー管理')
    .addItem('写真サムネイル一覧を右パネルに表示', 'openPhotoPreviewSidebar')
    .addSeparator()
    .addItem('1. ドライブ同期（未登録追加・変更/消失検知）', 'runDriveSync')
    .addItem('2. 配信用ファイル自動生成（std / hi 作成）', 'runGenerateDerivatives')
    .addItem('3. サイトへ公開（検証＆GitHub更新）', 'runPublishToGitHub')
    .addItem('4. 同期＋自動生成＋公開を一括実行', 'runSyncAndPublish')
    .addSeparator()
    .addItem('選択行の写真を別ファイルへ差し替え（ID維持）', 'replaceSelectedRowPhoto')
    .addItem('既存配信ファイル（std / hi）のファイル名をタイトルへ一括更新', 'runRenameDerivatives')
    .addSeparator()
    .addItem('管理：台帳シート一式を初期構築', 'initializeSpreadsheetStructure')
    .addItem('管理：スクリプトプロパティ設定確認', 'showConfigStatus')
    .addItem('管理：ロック強制解除（異常終了時のみ）', 'forceReleaseLockMenu')
    .addToUi();
}

/**
 * メニュー実行：ドライブ同期のみ
 */
function runDriveSync() {
  try {
    const stats = withSyncLock_('ドライブ同期', () => executeDriveSync_());
    if (!stats) return;

    const dateNote =
      stats.datesMissing > 0
        ? `\n撮影年月 未取得（Exif/XMPなし）: ${stats.datesMissing} 件` +
          '\n※Lightroom書き出し時にメタデータが含まれていない画像は手入力してください。'
        : '';

    notifyUser_(
      'ドライブ同期完了',
      `新規追加（下書き）: ${stats.added} 件\n` +
        `メタデータ更新: ${stats.updated} 件\n` +
        `撮影年月 自動取得: ${stats.datesFilled} 件\n` +
        `差し替え検知（版更新）: ${stats.replaced} 件\n` +
        `消失検知（要確認へ変更）: ${stats.missing} 件${dateNote}`
    );
  } catch (err) {
    notifyUser_('ドライブ同期エラー', err.message || String(err));
  }
}

/**
 * メニュー実行：配信用ファイル自動生成（01_標準サイズ / 02_高解像度版）
 */
function runGenerateDerivatives() {
  try {
    const stats = withSyncLock_('配信用ファイル自動生成', () => executeGenerateDerivatives_());
    if (!stats) return;

    const remainMsg =
      stats.remaining > 0
        ? `\n※時間保護のため残り ${stats.remaining} 件は未処理です。もう一度実行すると続きから生成されます。`
        : '';
    const lowResMsg =
      stats.skippedLowRes > 0
        ? `\n・長辺3000px未満のため高解像度版スキップ: ${stats.skippedLowRes} 件`
        : '';

    notifyUser_(
      '配信用ファイル自動生成完了',
      `01_標準サイズ（std）生成: ${stats.stdCreated} 件\n` +
        `02_高解像度版（hi）生成: ${stats.highCreated} 件${lowResMsg}${remainMsg}\n\n` +
        '※00_オリジナル は一切変更していません。'
    );
  } catch (err) {
    notifyUser_('自動生成エラー', err.message || String(err));
  }
}

/**
 * メニュー実行：検証＆GitHub 公開のみ
 */
function runPublishToGitHub() {
  try {
    const res = withSyncLock_('GitHub公開', () => executePublishToGitHub_());
    if (!res) return;

    if (res.skipped) {
      notifyUser_(
        '公開スキップ（変更なし）',
        `公開対象 ${res.publicCount} 件（全 ${res.totalRows} 行）は前回の公開内容と同一のため、更新をスキップしました。`
      );
      return;
    }

    const warnLine = res.warnings.length > 0 ? `\n\n警告 (${res.warnings.length}件):\n${res.warnings.slice(0, 5).join('\n')}` : '';
    notifyUser_(
      'GitHub 公開完了',
      `公開対象 ${res.publicCount} 件（全 ${res.totalRows} 行）を data/photos.json へ反映しました。\n` +
        `コミット: ${res.commitSha}\n` +
        `数分以内に GitHub Pages へ自動反映されます。${warnLine}`
    );
  } catch (err) {
    notifyUser_('公開エラー', err.message || String(err));
  }
}

/**
 * メニュー実行：ドライブ同期＋配信用自動生成＋GitHub 公開を一括実行
 */
function runSyncAndPublish() {
  try {
    const result = withSyncLock_('同期＋自動生成＋公開', () => {
      const syncStats = executeDriveSync_();
      const genStats = executeGenerateDerivatives_();
      const publishRes = executePublishToGitHub_();
      return { syncStats, genStats, publishRes };
    });
    if (!result) return;

    const { syncStats, genStats, publishRes } = result;
    const pubMsg = publishRes.skipped
      ? `公開スキップ（変更なし・公開 ${publishRes.publicCount} 件）`
      : `GitHub 更新完了（公開 ${publishRes.publicCount} 件 / コミット ${publishRes.commitSha}）`;

    notifyUser_(
      '同期＋自動生成＋公開 完了',
      `【ドライブ同期】\n` +
        `・新規追加（下書き）: ${syncStats.added} 件\n` +
        `・メタデータ更新: ${syncStats.updated} 件\n` +
        `・差し替え検知: ${syncStats.replaced} 件\n` +
        `・消失検知: ${syncStats.missing} 件\n\n` +
        `【配信用ファイル自動生成】\n` +
        `・標準サイズ（std）生成: ${genStats.stdCreated} 件\n` +
        `・高解像度版（hi）生成: ${genStats.highCreated} 件\n\n` +
        `【サイト公開】\n・${pubMsg}`
    );
  } catch (err) {
    notifyUser_('一括実行エラー', err.message || String(err));
  }
}

/**
 * メニュー実行：選択行の写真を別ファイルへ差し替え（ID維持）
 */
function replaceSelectedRowPhoto() {
  try {
    withSyncLock_('手動差し替え', () => executeReplaceSelectedRowPhoto_());
  } catch (err) {
    notifyUser_('差し替えエラー', err.message || String(err));
  }
}

/**
 * メニュー実行：既存配信ファイル（std / hi）のファイル名を {id}_{title}_{std|hi}.{ext} へ一括更新
 */
function runRenameDerivatives() {
  try {
    const stats = withSyncLock_('配信ファイル名一括更新', () => executeRenameDerivatives_());
    if (!stats) return;

    const remainMsg =
      stats.remaining > 0
        ? `\n※時間保護のため残り ${stats.remaining} 件は未処理です。もう一度実行すると続きから更新されます。`
        : '';

    notifyUser_(
      '配信ファイル名一括更新完了',
      `01_標準サイズ（std）リネーム: ${stats.stdRenamed} 件\n` +
        `02_高解像度版（hi）リネーム: ${stats.highRenamed} 件\n` +
        `変更不要（一致済み）: ${stats.unchanged} 件${remainMsg}\n\n` +
        '※00_オリジナル は一切変更していません。'
    );
  } catch (err) {
    notifyUser_('ファイル名更新エラー', err.message || String(err));
  }
}

/**
 * 定時トリガー専用：ドライブ同期のみ（サイレント実行）
 */
function scheduledDriveSync() {
  const stats = withSyncLock_('定時ドライブ同期', () => executeDriveSync_());
  if (stats) {
    Logger.log('定時ドライブ同期完了: ' + JSON.stringify(stats));
  }
}

/**
 * 定時トリガー専用：同期＋自動生成＋公開（サイレント実行）
 */
function scheduledSyncAndPublish() {
  const res = withSyncLock_('定時同期＋自動生成＋公開', () => {
    const syncStats = executeDriveSync_();
    const genStats = executeGenerateDerivatives_();
    const publishRes = executePublishToGitHub_();
    return { syncStats, genStats, publishRes };
  });
  if (res) {
    Logger.log('定時同期＋自動生成＋公開完了: ' + JSON.stringify(res));
  }
}

/**
 * スクリプトプロパティの設定状況をマスク付きで確認する
 */
function showConfigStatus() {
  const cfg = getConfig_();
  const mark = (v) => (v ? '設定済み' : '未設定');
  const msg =
    `DRIVE_FOLDER_ORIG_ID (00_オリジナル): ${mark(cfg.origFolderId)}\n` +
    `DRIVE_FOLDER_STD_ID (01_標準サイズ): ${mark(cfg.stdFolderId)}\n` +
    `DRIVE_FOLDER_HIGH_ID (02_高解像度版): ${mark(cfg.highFolderId)}\n` +
    `GITHUB_OWNER: ${cfg.githubOwner || '未設定'}\n` +
    `GITHUB_REPO: ${cfg.githubRepo || '未設定'}\n` +
    `GITHUB_BRANCH: ${cfg.githubBranch}\n` +
    `GITHUB_FILE_PATH: ${cfg.githubFilePath}\n` +
    `GITHUB_TOKEN: ${cfg.githubToken ? '設定済み（非表示）' : '未設定'}\n` +
    `LOCK_TTL_MINUTES: ${cfg.lockTtlMinutes} 分`;
  notifyUser_('スクリプトプロパティ設定状況', msg);
}
