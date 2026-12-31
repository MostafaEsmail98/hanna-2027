import { GIFT_CONTENT } from './content.js';

function wrapArabicText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function exportRoseKeepsake(sourceCanvas, filename = 'hanna-2027.png') {
  const width = 1080;
  const height = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#020816');
  grad.addColorStop(1, '#0b1e38');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  if (sourceCanvas) {
    ctx.save();
    ctx.globalAlpha = 0.85;
    const scale = Math.max(width / sourceCanvas.width, height / sourceCanvas.height);
    const drawW = sourceCanvas.width * scale;
    const drawH = sourceCanvas.height * scale;
    ctx.drawImage(sourceCanvas, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
    ctx.restore();

    const veil = ctx.createLinearGradient(0, 0, 0, height);
    veil.addColorStop(0, 'rgba(2, 8, 22, 0.56)');
    veil.addColorStop(0.45, 'rgba(2, 8, 22, 0.16)');
    veil.addColorStop(1, 'rgba(2, 8, 22, 0.86)');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.strokeStyle = 'rgba(149, 210, 250, 0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(64, 64, width - 128, height - 128);
  ctx.strokeStyle = 'rgba(245, 223, 176, 0.42)';
  ctx.strokeRect(84, 84, width - 168, height - 168);

  ctx.textAlign = 'center';
  ctx.direction = 'rtl';

  ctx.fillStyle = '#f5dfb0';
  ctx.font = '700 92px "Amiri", Georgia, serif';
  ctx.fillText(GIFT_CONTENT.yearTo, width / 2, 240);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 132px "Aref Ruqaa", "Amiri", serif';
  ctx.fillText(GIFT_CONTENT.heroLovePhrase, width / 2, 395);

  ctx.fillStyle = '#f4faff';
  ctx.font = '400 46px "Amiri", Georgia, serif';
  const lines = wrapArabicText(ctx, GIFT_CONTENT.finalLetter.keepsakeQuote, width - 220);
  let y = 1380;
  for (const line of lines) {
    ctx.fillText(line, width / 2, y);
    y += 74;
  }

  ctx.fillStyle = '#cdeaff';
  ctx.font = '400 38px "Amiri", Georgia, serif';
  ctx.fillText('وأنّي أحبكِ… أنتِ بداية روحي وأنتِ الختامُ.', width / 2, y + 36);

  ctx.fillStyle = '#f5dfb0';
  ctx.font = '700 34px "Amiri", Georgia, serif';
  ctx.fillText(GIFT_CONTENT.finalLetter.signature, width / 2, height - 140);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return false;

  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'بحبك ي حنه · 2027' });
      return true;
    } catch {
      // Fallback to direct download
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return true;
}
