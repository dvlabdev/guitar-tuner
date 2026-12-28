// Preferenze salvate sul dispositivo. Se la memoria del sito è disattivata,
// la scelta vale solo per la visita in corso.
export function load(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Facoltativo.
  }
}
