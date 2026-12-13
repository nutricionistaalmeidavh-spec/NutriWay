export function preference(key: string) {
  try {
    return localStorage.getItem('nw.ui.' + key) === '1';
  } catch {
    return false;
  }
}
export function remember(key: string, on: boolean) {
  try {
    localStorage.setItem('nw.ui.' + key, on ? '1' : '0');
  } catch {
    /* Preferência válida só nesta tela. */
  }
}
export function setDark(on: boolean) {
  document.documentElement.classList.toggle('nw-dark', on);
  remember('dark', on);
}
