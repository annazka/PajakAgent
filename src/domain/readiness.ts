// Simulasi sesuai tabel PRD v2. Server memasok hasil pemeriksaan dan batas omzet.
export type Review = {
  eligible: boolean
  rulesVersion: string | null
  mappingConfirmed: boolean
  coverage: 'complete' | 'missing-additions-only' | 'missing-unknown'
  lower: number | null
  upper: number | null
  crossingMonthKnown: boolean
}

const threshold = 500_000_000
const hold = (reason: string) => ({ ready: false, reason } as const)

export function evaluateReadiness(review: Review) {
  if (!review.eligible) return hold('Periksa kelayakan profil penjual.')
  if (!review.rulesVersion?.trim()) return hold('Verifikasi versi aturan untuk periode ini.')
  if (!review.mappingConfirmed) return hold('Konfirmasi pemetaan kolom laporan.')

  const { lower, upper, coverage } = review
  if (coverage !== 'complete' && coverage !== 'missing-additions-only') {
    return hold('Lengkapi laporan yang bisa mengubah batas bawah omzet.')
  }
  if (lower === null || !Number.isSafeInteger(lower) || lower < 0 ||
      (upper !== null && (!Number.isSafeInteger(upper) || upper < lower)) ||
      (coverage === 'complete' && upper === null)) {
    return hold('Periksa rentang omzet dan sumber perhitungannya.')
  }
  if (lower > threshold) {
    return {
      ready: true,
      category: 'melebihi',
      warning: coverage !== 'complete' || !review.crossingMonthKnown
        ? 'Bulan pertama melewati ambang perlu diperiksa sebelum menetapkan tenggat.'
        : null,
    } as const
  }
  if (coverage !== 'complete') return hold('Lengkapi laporan kanal yang belum tersedia.')
  if (upper === null || upper > threshold) return hold('Periksa transaksi yang dapat mengubah jenis surat.')
  return { ready: true, category: 'sampai dengan', warning: null } as const
}
