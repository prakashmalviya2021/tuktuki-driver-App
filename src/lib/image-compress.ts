// पूरे ऐप में फ़ोटो को 200KB - 250KB के बीच उच्च गुणवत्ता में कंप्रेस करने का नियम
export async function compressImage(file: File, maxSide = 1600, targetMaxKb = 250): Promise<File> {
  // यदि फ़ाइल इमेज नहीं है (जैसे PDF), तो बिना बदले जाने दें
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;

  try {
    const bitmap = await createImageBitmap(file);
    let currentWidth = bitmap.width;
    let currentHeight = bitmap.height;

    // प्राथमिक रिसाइज़िंग यदि फ़ोटो बहुत बड़ी हो
    if (Math.max(currentWidth, currentHeight) > maxSide) {
      const scale = maxSide / Math.max(currentWidth, currentHeight);
      currentWidth = Math.round(currentWidth * scale);
      currentHeight = Math.round(currentHeight * scale);
    }

    const canvas = document.createElement('canvas');
    canvas.width = currentWidth;
    canvas.height = currentHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    // स्मूथ रेंडरिंग
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, currentWidth, currentHeight);

    // 200KB - 250KB के लक्ष्य के लिए क्वालिटी समायोजन
    let quality = 0.85;
    let blob: Blob | null = await new Promise(r => canvas.toBlob(r, 'image/jpeg', quality));

    const maxBytes = targetMaxKb * 1024; // 250 KB
    const minBytes = 180 * 1024;        // ~200 KB

    // यदि साइज़ 250KB से बड़ा है, तो क्वालिटी को थोड़ा घटाकर चेक करें
    while (blob && blob.size > maxBytes && quality > 0.45) {
      quality -= 0.1;
      blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', quality));
    }

    if (!blob) return file;

    const newName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], newName, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}
