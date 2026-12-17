/**
 * Adapter de transferência de arquivos (exportar/importar).
 * A implementação web usa download via <a> e seleção via <input type="file">.
 * No Android (Capacitor), basta criar outra implementação usando
 * `@capacitor/filesystem` + `@capacitor/share` e trocá-la em `getFileAdapter()`.
 */
export interface FileTransferAdapter {
  saveTextFile(fileName: string, content: string, mimeType: string): Promise<void>;
  pickTextFile(accept: string): Promise<{ name: string; content: string } | null>;
}

export const webFileAdapter: FileTransferAdapter = {
  async saveTextFile(fileName, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  pickTextFile(accept) {
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.style.display = 'none';
      input.addEventListener('change', () => {
        const file = input.files?.[0];
        input.remove();
        if (!file) {
          resolve(null);
          return;
        }
        file
          .text()
          .then((content) => resolve({ name: file.name, content }))
          .catch(reject);
      });
      input.addEventListener('cancel', () => {
        input.remove();
        resolve(null);
      });
      document.body.appendChild(input);
      input.click();
    });
  },
};

let current: FileTransferAdapter = webFileAdapter;

export function getFileAdapter(): FileTransferAdapter {
  return current;
}

/** Permite substituir o adapter (ex.: Capacitor no Android ou mocks em testes). */
export function setFileAdapter(adapter: FileTransferAdapter): void {
  current = adapter;
}
