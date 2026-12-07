import logoUrl from '../assets/logo.png';

let cached;

/** Loads the group logo once and returns it as a data URL for jsPDF. */
export function loadLogoDataUrl() {
  if (!cached) {
    cached = fetch(logoUrl)
      .then((r) => r.blob())
      .then(
        (blob) =>
          new Promise((resolve, reject) => {
            const fr = new FileReader();
            fr.onload = () => resolve(fr.result);
            fr.onerror = reject;
            fr.readAsDataURL(blob);
          }),
      )
      .catch(() => {
        cached = undefined; // retry next time; the PDF still builds without the logo
        return undefined;
      });
  }
  return cached;
}

export { logoUrl };
