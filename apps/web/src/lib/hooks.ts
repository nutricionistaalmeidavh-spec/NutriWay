import { useState } from 'react';

/**
 * Executa `reset` (que só deve chamar setters deste componente) quando algum valor de `deps`
 * muda, durante a renderização — o padrão recomendado pelo React para "ajustar estado quando
 * uma prop muda", sem o render extra de um useEffect que chama setState.
 * https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
 */
export function useResetOnChange(deps: readonly unknown[], reset: () => void) {
  const [prev, setPrev] = useState(deps);
  if (prev.length !== deps.length || prev.some((v, i) => !Object.is(v, deps[i]))) {
    setPrev(deps);
    reset();
  }
}
