export const W = { acc: '#3a63d6', or: '#E0662A', ok: '#1f9d6b', err: '#d64545', warn: '#e09a00', neu: '#8a94a8' }
export const SRV_HEX = ['#3a63d6', '#E0662A', '#1f9d6b', '#8f75e6']

export const KAT = {
  mk: ['Kandidat MK (MK beda tulis)', '#2A4BA8'],
  nominal: ['Selisih nominal (tidak bisa di-match)', '#E0662A'],
  int: ['Hanya ada di internal', '#e09a00'],
  eks: ['Hanya ada di eksternal', '#8f75e6'],
}
export const katDari = (kategori, t) => kategori.get(t.id) || (t.sisi === 'INTERNAL' ? 'int' : 'eks')
export const SRV_WARNA = ['', 'c1', 'c2', 'c3']
