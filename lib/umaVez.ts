/** Submit and blur both confirm an edit; this lets only the first through until `rearmar`. */
export function umaVez() {
  let usada = false;
  return {
    rearmar: () => { usada = false; },
    tomar: (): boolean => (usada ? false : (usada = true)),
  };
}
