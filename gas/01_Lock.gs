/**
 * 98_ロック制御 による二重実行防止モジュール
 *
 * GAS 標準の LockService（短時間のシート読み書き競合防止）と
 * スプレッドシート上の 98_ロック制御（長時間ジョブの可視化・二重起動防止・TTL 自動回収）
 * を組み合わせて排他制御を行う。
 */

const LOCK_CELLS = Object.freeze({
  STATUS: 'B2',      // IDLE | RUNNING
  OWNER: 'B3',       // 実行者 / ジョブ名
  LOCKED_AT: 'B4',   // ロック取得日時 (ISO 8601)
  TOKEN: 'B5',       // 実行ごとの一意トークン (UUID)
  TTL_MIN: 'B6',     // タイムアウト閾値（分）
  LAST_RESULT: 'B7', // 最終実行結果サマリー
});

/**
 * ロックを取得して処理を実行し、完了/例外を問わず必ずロックを解放する
 * @param {string} jobName 実行ジョブ名
 * @param {Function} callback 実行本体
 * @return {*} callback の戻り値（ロック競合時は null）
 */
function withSyncLock_(jobName, callback) {
  const token = acquireSyncLock_(jobName);
  if (!token) {
    return null;
  }

  let resultMessage = '成功';
  try {
    return callback();
  } catch (err) {
    resultMessage = `エラー: ${err.message || err}`;
    throw err;
  } finally {
    releaseSyncLock_(token, `${formatJstReadable_()} [${jobName}] ${resultMessage}`);
  }
}

/**
 * 98_ロック制御 のロックを取得する。他プロセス実行中の場合は null を返す。
 */
function acquireSyncLock_(jobName) {
  const scriptLock = LockService.getScriptLock();
  if (!scriptLock.tryLock(10000)) {
    notifyUser_('実行スキップ', 'ロック状態の取得待ちでタイムアウトしました。しばらく待ってから再実行してください。');
    return null;
  }

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const lockSheet = ss.getSheetByName(SHEET_NAMES.LOCK);
    if (!lockSheet) {
      throw new Error(`シート「${SHEET_NAMES.LOCK}」が見つかりません。先に「台帳シート一式を初期構築」を実行してください。`);
    }

    const config = getConfig_();
    const status = String(lockSheet.getRange(LOCK_CELLS.STATUS).getValue() || 'IDLE').trim();
    const owner = String(lockSheet.getRange(LOCK_CELLS.OWNER).getValue() || '').trim();
    const lockedAtRaw = lockSheet.getRange(LOCK_CELLS.LOCKED_AT).getValue();
    const ttlMinutes = Number(lockSheet.getRange(LOCK_CELLS.TTL_MIN).getValue()) || config.lockTtlMinutes;

    const now = new Date();
    if (status === 'RUNNING') {
      const lockedAt = lockedAtRaw instanceof Date ? lockedAtRaw : new Date(String(lockedAtRaw || ''));
      const elapsedMin = Number.isNaN(lockedAt.getTime())
        ? Number.POSITIVE_INFINITY
        : (now.getTime() - lockedAt.getTime()) / 60000;

      if (elapsedMin < ttlMinutes) {
        const remainMin = Math.max(1, Math.ceil(ttlMinutes - elapsedMin));
        notifyUser_(
          '二重実行防止（実行中）',
          `現在ほかの同期・公開処理が実行中です。\n` +
            `実行者: ${owner || '不明'}\n` +
            `開始時刻: ${lockedAtRaw}\n` +
            `数分待ってから再実行してください（最大約 ${remainMin} 分でタイムアウト解除）。`
        );
        return null;
      }

      Logger.log(
        `警告: TTL (${ttlMinutes}分) を超過した残留ロック（owner=${owner}, lockedAt=${lockedAtRaw}）を自動回収します。`
      );
    }

    const token = Utilities.getUuid();
    let actor = '';
    try {
      actor = Session.getActiveUser().getEmail() || '';
    } catch (e) {
      actor = '';
    }
    const ownerLabel = actor ? `${jobName} (${actor})` : `${jobName} (trigger)`;

    lockSheet.getRange(LOCK_CELLS.STATUS).setValue('RUNNING');
    lockSheet.getRange(LOCK_CELLS.OWNER).setValue(ownerLabel);
    lockSheet.getRange(LOCK_CELLS.LOCKED_AT).setValue(formatJstNow_());
    lockSheet.getRange(LOCK_CELLS.TOKEN).setValue(token);
    if (!lockSheet.getRange(LOCK_CELLS.TTL_MIN).getValue()) {
      lockSheet.getRange(LOCK_CELLS.TTL_MIN).setValue(config.lockTtlMinutes);
    }
    SpreadsheetApp.flush();
    return token;
  } finally {
    scriptLock.releaseLock();
  }
}

/**
 * 自身が取得したトークンと一致する場合のみロックを解放する
 */
function releaseSyncLock_(token, summary) {
  const scriptLock = LockService.getScriptLock();
  scriptLock.tryLock(10000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const lockSheet = ss.getSheetByName(SHEET_NAMES.LOCK);
    if (!lockSheet) return;

    const currentToken = String(lockSheet.getRange(LOCK_CELLS.TOKEN).getValue() || '').trim();
    if (currentToken === token) {
      lockSheet.getRange(LOCK_CELLS.STATUS).setValue('IDLE');
      lockSheet.getRange(LOCK_CELLS.TOKEN).setValue('');
      if (summary) {
        lockSheet.getRange(LOCK_CELLS.LAST_RESULT).setValue(summary);
      }
      SpreadsheetApp.flush();
    }
  } finally {
    scriptLock.releaseLock();
  }
}

/**
 * 管理者向け：異常終了時に手動でロックを強制解除する
 */
function forceReleaseLockMenu() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lockSheet = ss.getSheetByName(SHEET_NAMES.LOCK);
  if (!lockSheet) {
    notifyUser_('エラー', `シート「${SHEET_NAMES.LOCK}」が見つかりません。`);
    return;
  }
  lockSheet.getRange(LOCK_CELLS.STATUS).setValue('IDLE');
  lockSheet.getRange(LOCK_CELLS.TOKEN).setValue('');
  lockSheet.getRange(LOCK_CELLS.LAST_RESULT).setValue(`${formatJstReadable_()} [管理者操作] ロックを強制解除`);
  SpreadsheetApp.flush();
  notifyUser_('ロック解除完了', '98_ロック制御 を IDLE に戻しました。');
}
