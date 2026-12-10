import type * as THREE from 'three'
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'

import { i18n } from '../../i18n'

function formatSafeExportDate(simDate: Date | undefined): string {
  const d = simDate && !Number.isNaN(simDate.getTime()) ? simDate : new Date()
  const year = d.getUTCFullYear()
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  if (year <= 0) {
    const bc = i18n.t('datepicker.bc') || 'BC'
    return `${Math.abs(year) + 1}${bc}-${mm}-${dd}`
  }
  return `${String(year).padStart(4, '0')}-${mm}-${dd}`
}

/**
 * Renders the current observatory viewport with an unobtrusive telemetry watermark
 * and triggers a PNG download.
 */
export function exportObservatoryScreenshot(
  renderer: THREE.WebGLRenderer,
  composer: EffectComposer,
  rawTargetName: string,
  simDate: Date,
): void {
  if (!renderer || !composer) {
    return
  }

  const srcCanvas = renderer.domElement
  if (!srcCanvas || srcCanvas.width <= 0 || srcCanvas.height <= 0) {
    return
  }

  try {
    composer.render()

    const exportCanvas = document.createElement('canvas')
    exportCanvas.width = srcCanvas.width
    exportCanvas.height = srcCanvas.height
    const ctx = exportCanvas.getContext('2d')
    if (!ctx) {
      return
    }

    ctx.drawImage(srcCanvas, 0, 0)

    const w = exportCanvas.width
    const h = exportCanvas.height
    const pad = Math.min(24, Math.max(8, Math.floor(w * 0.04)))
    const badgeWidth = Math.min(380, Math.max(Math.min(240, w - pad * 2), w * 0.48))
    const badgeHeight = 52
    const badgeX = Math.max(pad, w - badgeWidth - pad)
    const badgeY = Math.max(pad, h - badgeHeight - pad)
    const maxTextWidth = Math.max(0, badgeWidth - 32)

    const localizedTarget = i18n.getLocalizedName(rawTargetName) || rawTargetName || 'Solar System'
    const dateLabel = formatSafeExportDate(simDate)

    ctx.save()
    ctx.fillStyle = 'rgba(6, 12, 26, 0.82)'
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(badgeX, badgeY, badgeWidth, badgeHeight, 10)
    } else {
      ctx.rect(badgeX, badgeY, badgeWidth, badgeHeight)
    }
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = '#38bdf8'
    ctx.font = 'bold 12px "JetBrains Mono", monospace'
    ctx.fillText('SOLAR SYSTEM OBSERVATORY', badgeX + 16, badgeY + 22, maxTextWidth)

    ctx.fillStyle = '#cbd5e1'
    ctx.font = '11px "Inter", sans-serif'
    ctx.fillText(`${localizedTarget}  •  UTC ${dateLabel}`, badgeX + 16, badgeY + 40, maxTextWidth)
    ctx.restore()

    exportCanvas.toBlob((blob) => {
      if (!blob) {
        return
      }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      const cleanName =
        (rawTargetName || 'solar-system')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'solar-system'
      a.download = `${cleanName}-${dateLabel}.png`
      a.href = url
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }, 'image/png')
  } catch (e) {
    console.warn('Screenshot capture failed:', e)
  }
}
