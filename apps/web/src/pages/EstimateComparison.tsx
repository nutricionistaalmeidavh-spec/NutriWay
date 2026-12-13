import { calculateAssessment, type AssessmentInput } from '../../../../packages/shared/src/assessment';
export function EstimateComparison({ input }: { input: AssessmentInput }) {
  const labels = { mifflin: 'Mifflin–St Jeor', harris: 'Harris–Benedict', fao: 'FAO/OMS' };
  return (
    <details className="rounded-xl border p-3 text-sm">
      <summary className="cursor-pointer font-semibold">Comparar estimativas de energia</summary>
      <p className="my-2">
        Mesmas medidas e fator de atividade ({input.activity}). Apenas o método selecionado será registrado.
      </p>
      <table className="w-full text-left tabular-nums">
        <caption>Energia em kcal/dia</caption>
        <thead>
          <tr>
            <th scope="col">Método</th>
            <th scope="col">Repouso</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(labels) as AssessmentInput['formula'][]).map((formula) => {
            let cells;
            try {
              const r = calculateAssessment({ ...input, formula });
              cells = (
                <>
                  <td>{Math.round(r.resting)}</td>
                  <td>{Math.round(r.expenditure)}</td>
                </>
              );
            } catch (error) {
              cells = <td colSpan={2}>{error instanceof Error ? error.message : 'Indisponível'}</td>;
            }
            return (
              <tr key={formula} className="border-t">
                <th scope="row" className="py-2">
                  {labels[formula]}
                  {formula === input.formula ? ' (selecionado)' : ''}
                </th>
                {cells}
              </tr>
            );
          })}
        </tbody>
      </table>
    </details>
  );
}
