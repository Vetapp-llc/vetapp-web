// Only classify a single typed key. A browser's UI locale need not match its keyboard.
export function keyboardScript(key: string) {
  if (!/^\p{Letter}$/u.test(key)) return null;
  if (/\p{Script=Georgian}/u.test(key)) return "georgian";
  if (/\p{Script=Cyrillic}/u.test(key)) return "cyrillic";
  if (/\p{Script=Latin}/u.test(key)) return "latin";
  return "otherScript";
}
