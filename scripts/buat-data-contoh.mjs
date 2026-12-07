// Membuat supabase/data-contoh-1.sql, -2.sql, ... dari data demo yang sama dengan
// mode demo aplikasi. Dipecah supaya tiap file muat di SQL Editor Supabase.
// Jalankan: npm run data-contoh
import { readFileSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs'
import { buatDataDemo } from '../src/demo.js'
import { ATURAN, LAINNYA, POLA_UANG, POLA_CABANG, POLA_GL, AWAL_INTACT } from '../src/demoKolom.js'

const modulJson = JSON.parse(readFileSync(new URL('../src/demoModules.json', import.meta.url)))
const { modul, trx } = buatDataDemo(modulJson)
const q = (v) => (v === null || v === undefined ? 'null' : typeof v === 'number' ? String(v) : "'" + String(v).replace(/'/g, "''") + "'")
const out = []
out.push(`do $$ begin if exists (select 1 from public.transaksi_rekon) then raise exception 'Tabel transaksi_rekon sudah berisi data. Data contoh tidak dimasukkan supaya tidak dobel.'; end if; end $$;`)

const servers = [...new Set(modul.map((m) => m.server))].sort()
for (const s of servers) {
  const t = s.replace(/ /g, '_')
  out.push(`create table if not exists public."${t}" (id bigint generated always as identity primary key, "ObjectiveID" text, "NAME" text, "ObjectiveName" text, "Active/Inactive" text, "Terakhir_Jalan" text, "STATUS_REKON" text, "STATUS_TRANSAKSI" text);`)
  out.push(`alter table public."${t}" enable row level security;`)
  out.push(`drop policy if exists baca_login on public."${t}";`)
  out.push(`create policy baca_login on public."${t}" for select to authenticated using (public.peran_saya() is not null);`)
  out.push(`grant select on public."${t}" to authenticated;`)
  const rows = modul.filter((m) => m.server === s).map((m) => `(${[m.objectiveId, m.nama, m.modul, m.aktif ? 'Active' : 'Inactive', m.terakhirJalan, m.statusRekon, m.statusTransaksi].map(q).join(',')})`)
  out.push(`insert into public."${t}" ("ObjectiveID","NAME","ObjectiveName","Active/Inactive","Terakhir_Jalan","STATUS_REKON","STATUS_TRANSAKSI") values\n${rows.join(',\n')};`)
}

// Potong per ~600 baris tanpa memisahkan pasangan Matched (foreign key dicek per perintah).
const kol = ['id', 'server', 'sisi', 'tanggal', 'modul', 'unit_kerja', 'objective_id', 'status_trx', 'nominal', 'referensi', 'status', 'alasan', 'pasangan_id', 'metode_match']
let chunk = [], maxId = 0
const ids = new Set()
const flush = () => {
  if (!chunk.length) return
  out.push(`insert into public.transaksi_rekon (${kol.join(',')}) overriding system value values\n${chunk.map((r) => '(' + kol.map((k) => q(r[k])).join(',') + ')').join(',\n')};`)
  chunk = []; ids.clear()
}
for (const r of trx) {
  chunk.push(r); ids.add(r.id); maxId = Math.max(maxId, r.id)
  const pasanganBelum = chunk.some((x) => x.pasangan_id && !ids.has(x.pasangan_id))
  if (chunk.length >= 600 && !pasanganBelum) flush()
}
flush()
out.push(`select setval(pg_get_serial_sequence('public.transaksi_rekon', 'id'), ${maxId});`)

// Bagi per file maks. ~300 KB (SQL Editor Supabase menolak query yang terlalu besar).
const BATAS = 300 * 1024
const bagian = [[]]
let ukuran = 0
for (const st of out) {
  if (ukuran + st.length > BATAS && bagian[bagian.length - 1].length) { bagian.push([]); ukuran = 0 }
  bagian[bagian.length - 1].push(st); ukuran += st.length + 1
}
const dir = new URL('../supabase/', import.meta.url)
for (const f of readdirSync(dir)) if (/^data-contoh(-\d+)?\.sql$/.test(f)) unlinkSync(new URL(f, dir))
bagian.forEach((isi, k) => {
  const head = [
    `-- DATA CONTOH bagian ${k + 1} dari ${bagian.length}. Jalankan SETELAH setup.sql, berurutan dari bagian 1.`,
    '-- Dibuat otomatis oleh scripts/buat-data-contoh.mjs. Hanya untuk uji coba, bukan data asli.',
    'begin;',
  ]
  writeFileSync(new URL(`data-contoh-${k + 1}.sql`, dir), [...head, ...isi, 'commit;'].join('\n') + '\n')
})
// Kolom rincian GL untuk data contoh. Rumus sama dengan src/demoKolom.js.
const kasus = (k) => `case ${ATURAN.map((a) => `when upper(mk) ~ '${a[0]}' then ${q(a[k])}`).join(' ')} else ${q(LAINNYA[k - 1])} end`
const hariSql = "(tanggal - date '1970-01-01')"
writeFileSync(new URL('data-contoh-kolom.sql', dir), `-- Mengisi kolom cur, branch, intact, gl_name, sic, kategori_fitur pada DATA CONTOH (isinya karangan).
-- Jalankan SETELAH setup.sql dan data-contoh-1..${bagian.length}.sql. Boleh diulang. JANGAN dipakai kalau tabel berisi data asli.
-- Dibuat otomatis oleh scripts/buat-data-contoh.mjs.
do $$ begin
  if (select count(*) from public.transaksi_rekon where id <= ${maxId}) <> ${trx.length} or exists (select 1 from public.transaksi_rekon where id > ${maxId})
     or not exists (select 1 from public.transaksi_rekon where modul = 'DUMMY_MATCH_CTO_H1') then
    raise exception 'Isi transaksi_rekon bukan data contoh. Tidak ada yang diubah.';
  end if;
end $$;
update public.transaksi_rekon set
  cur = coalesce(substring(upper(mk) from '${POLA_UANG}'), 'IDR'),
  branch = coalesce(substring(upper(mk) from '${POLA_CABANG}'), (99101 + ${hariSql} % 7)::text),
  intact = case when upper(mk) ~ '${POLA_GL}' then null else (case server ${Object.entries(AWAL_INTACT).map(([s, n]) => `when '${s}' then ${n}`).join(' ')} end + ${hariSql} % 28)::text end,
  gl_name = ${kasus(1)},
  sic = ${kasus(2)},
  kategori_fitur = ${kasus(3)};
`)
console.log(`${modul.length} modul, ${trx.length} baris transaksi -> supabase/data-contoh-1..${bagian.length}.sql`)
