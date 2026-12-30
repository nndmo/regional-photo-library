#!/usr/bin/env node
/**
 * 01_写真台帳 由来JSONのバリデーション＆公開用 data/photos.json 生成スクリプト（依存なし）
 *
 * 使い方:
 *   node scripts/validate-photos.mjs data/photos.sample.json
 *   node scripts/validate-photos.mjs data/photos.sample.json --out data/photos.json
 */

import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_STATUS = new Set(['公開', '下書き', '非公開', '要確認']);
const ALLOWED_SEASON = new Set(['春', '夏', '秋', '冬', '通年']);
const ALLOWED_LICENSE = new Set(['可', '不可', '要確認']);
const ALLOWED_ORIENTATION = new Set(['landscape', 'portrait', 'square']);

const REQUIRED_PUBLIC_FIELDS = [
  'id',
  'title',
  'genre',
  'area',
  'spot',
  'season',
  'credit',
  'license_commercial',
  'license_edit',
  'license_credit',
  'driveNormalUrl',
];

function parseTags(val) {
  if (Array.isArray(val)) {
    return val.map((v) => String(v ?? '').trim()).filter(Boolean);
  }
  if (typeof val === 'string') {
    return val
      .split(/[,、\n]/)
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
}

function inferOrientation(width, height) {
  if (!width || !height) return 'landscape';
  if (Math.abs(width - height) / Math.max(width, height) < 0.05) return 'square';
  return width > height ? 'landscape' : 'portrait';
}

function isValidUrl(value) {
  return /^(https?:\/\/|\.\/|\/)/.test(value);
}

function validateAndBuild(inputRows) {
  const errors = [];
  const warnings = [];
  const seenIds = new Set();
  const publicPhotos = [];

  inputRows.forEach((raw, idx) => {
    const rowLabel = `レコード#${idx + 1}`;
    if (!raw || typeof raw !== 'object') {
      errors.push(`${rowLabel}: オブジェクトではありません`);
      return;
    }

    const id = String(raw.id ?? '').trim();
    const status = String(raw.status ?? '').trim();

    if (!/^\d{3,}$/.test(id)) {
      errors.push(`${rowLabel}: id は3桁以上のゼロ埋め半角数字である必要があります ("${id}")`);
      return;
    }

    if (seenIds.has(id)) {
      errors.push(`${rowLabel} (ID:${id}): IDが重複しています`);
      return;
    }
    seenIds.add(id);

    if (!ALLOWED_STATUS.has(status)) {
      errors.push(`${rowLabel} (ID:${id}): status が不正です ("${status}")`);
      return;
    }

    if (status !== '公開') {
      return;
    }

    for (const field of REQUIRED_PUBLIC_FIELDS) {
      const value = String(raw[field] ?? '').trim();
      if (!value) {
        errors.push(`${rowLabel} (ID:${id}): 必須項目 "${field}" が未入力です`);
      }
    }

    const season = String(raw.season ?? '').trim();
    if (season && !ALLOWED_SEASON.has(season)) {
      errors.push(`${rowLabel} (ID:${id}): season が許可値外です ("${season}")`);
    }

    for (const key of ['license_commercial', 'license_edit', 'license_credit']) {
      const val = String(raw[key] ?? '').trim();
      if (val && !ALLOWED_LICENSE.has(val)) {
        errors.push(`${rowLabel} (ID:${id}): ${key} が許可値外です ("${val}")`);
      }
    }

    const driveNormalUrl = String(raw.driveNormalUrl ?? '').trim();
    const driveHighUrl = String(raw.driveHighUrl ?? '').trim();

    if (driveNormalUrl && !isValidUrl(driveNormalUrl)) {
      errors.push(`${rowLabel} (ID:${id}): driveNormalUrl のURL形式が不正です ("${driveNormalUrl}")`);
    }
    if (driveHighUrl && !isValidUrl(driveHighUrl)) {
      errors.push(`${rowLabel} (ID:${id}): driveHighUrl のURL形式が不正です ("${driveHighUrl}")`);
    }

    const width = Number(raw.width) || 0;
    const height = Number(raw.height) || 0;
    if (width <= 0 || height <= 0) {
      warnings.push(`${rowLabel} (ID:${id}): width/height が未設定または0以下です`);
    }

    let orientation = String(raw.orientation ?? '').trim();
    if (!ALLOWED_ORIENTATION.has(orientation)) {
      orientation = inferOrientation(width, height);
      warnings.push(`${rowLabel} (ID:${id}): orientation を "${orientation}" として自動補完しました`);
    }

    const computedPrintReady = Math.max(width, height) >= 3000 && Boolean(driveHighUrl);
    if (typeof raw.printReady === 'boolean' && raw.printReady !== computedPrintReady) {
      warnings.push(
        `${rowLabel} (ID:${id}): printReady(${raw.printReady}) を実測ルール(${computedPrintReady})へ補正しました`
      );
    }

    let featuredRank = null;
    if (raw.featuredRank !== '' && raw.featuredRank !== null && raw.featuredRank !== undefined) {
      const n = Number(raw.featuredRank);
      if (!Number.isFinite(n)) {
        errors.push(`${rowLabel} (ID:${id}): featuredRank は数値である必要があります`);
      } else {
        featuredRank = n;
      }
    }

    const version = String(raw.version ?? 'v1').trim() || 'v1';
    if (!/^v\d+$/.test(version)) {
      warnings.push(`${rowLabel} (ID:${id}): version が推奨形式(v1, v2...)ではありません ("${version}")`);
    }

    // memo（内部メモ）は意図的に除外
    publicPhotos.push({
      id,
      status: '公開',
      title: String(raw.title ?? '').trim(),
      genre: String(raw.genre ?? '').trim(),
      area: String(raw.area ?? '').trim(),
      spot: String(raw.spot ?? '').trim(),
      event: String(raw.event ?? '').trim(),
      season,
      tags: parseTags(raw.tags),
      aliases: String(raw.aliases ?? '').trim(),
      credit: String(raw.credit ?? '').trim(),
      license_commercial: String(raw.license_commercial ?? '').trim(),
      license_edit: String(raw.license_edit ?? '').trim(),
      license_credit: String(raw.license_credit ?? '').trim(),
      featuredRank,
      date: String(raw.date ?? '').trim(),
      width,
      height,
      orientation,
      printReady: computedPrintReady,
      driveNormalUrl,
      driveHighUrl,
      version,
    });
  });

  // 最終防御：出力に memo キーが絶対に混入していないことを確認
  const leakedMemo = publicPhotos.some((p) => Object.prototype.hasOwnProperty.call(p, 'memo'));
  if (leakedMemo) {
    errors.push('致命的エラー: 出力データに内部メモ (memo) が含まれています');
  }

  return { errors, warnings, publicPhotos };
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error('使い方: node scripts/validate-photos.mjs <input.json> [--out <output.json>]');
    process.exit(1);
  }

  const inputPath = path.resolve(args[0]);
  const outFlagIdx = args.indexOf('--out');
  const outPath = outFlagIdx !== -1 && args[outFlagIdx + 1] ? path.resolve(args[outFlagIdx + 1]) : null;

  const rawText = fs.readFileSync(inputPath, 'utf8');
  const parsed = JSON.parse(rawText);
  const rows = Array.isArray(parsed) ? parsed : parsed?.photos;

  if (!Array.isArray(rows)) {
    console.error('エラー: 入力JSONに配列または photos 配列が見つかりません');
    process.exit(1);
  }

  const { errors, warnings, publicPhotos } = validateAndBuild(rows);

  if (warnings.length > 0) {
    console.warn(`警告 (${warnings.length}件):`);
    warnings.forEach((w) => console.warn(`  - ${w}`));
  }

  if (errors.length > 0) {
    console.error(`バリデーションエラー (${errors.length}件):`);
    errors.forEach((e) => console.error(`  - ${e}`));
    process.exit(1);
  }

  console.log(
    `OK: 全${rows.length}件を検証完了（公開対象 ${publicPhotos.length}件 / 非公開除外 ${rows.length - publicPhotos.length}件 / memo除外済み）`
  );

  if (outPath) {
    const outputPayload = {
      generatedAt: new Date().toISOString(),
      source: path.basename(inputPath),
      photos: publicPhotos,
    };
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${JSON.stringify(outputPayload, null, 2)}\n`, 'utf8');
    console.log(`出力完了: ${outPath}`);
  }
}

main();
