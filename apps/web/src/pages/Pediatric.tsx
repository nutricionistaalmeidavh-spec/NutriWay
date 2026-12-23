import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  calculateGrowth,
  bundledWhoReference,
  selectWhoReference,
  type GrowthInput,
  type GrowthReference,
} from '../../../../packages/shared/src/growth';
const css = 'nw-field w-full';
export function Pediatric({
  onSave,
  sex: registeredSex,
  age,
  weightHint,
  heightHint,
}: {
  onSave: (input: GrowthInput) => Promise<void>;
  sex?: string | null;
  age?: { months: number; days: number } | null;
  weightHint?: string;
  heightHint?: string;
}) {
  const known = registeredSex === 'F' || registeredSex === 'M' ? registeredSex : null;
  const [sex, setSex] = useState<'F' | 'M'>(known ?? 'F'),
    [months, setMonths] = useState(age ? String(age.months) : ''),
    [days, setDays] = useState(age ? String(age.days) : ''),
    [weight, setWeight] = useState(''),
    [height, setHeight] = useState(''),
    [indicator, setIndicator] = useState<GrowthReference['indicator']>('bmi'),
    [measurement, setMeasurement] = useState<'standing' | 'recumbent'>('standing'),
    [file, setFile] = useState(''),
    [fileName, setFileName] = useState(''),
    [problem, setProblem] = useState(''),
    [confirmed, setConfirmed] = useState(false),
    [extraMeasure, setExtraMeasure] = useState('');
  const standard = Number(months) < 60 ? 'WHO2006' : 'WHO2007';
  const n = (v: string) => (v.trim() === '' ? NaN : Number(v));
  let result: ReturnType<typeof calculateGrowth> | null = null,
    input: GrowthInput | null = null,
    error = '';
  if (confirmed && months && weight && height) {
    try {
      const ageMonths = n(months),
        ageDays = standard === 'WHO2006' ? n(days) : undefined;
      const reference = file
        ? selectWhoReference(file, { standard, indicator, sex, ageMonths, ageDays, measurement })
        : bundledWhoReference({
            standard,
            indicator,
            sex,
            ageMonths,
            ageDays,
            measurement,
            height: n(height),
          });
      input = {
        sex,
        ageMonths,
        ageDays,
        weight: n(weight),
        height: n(height),
        measurement,
        reference,
        ...(['head', 'arm', 'triceps', 'subscapular'].includes(indicator)
          ? { measurementValue: n(extraMeasure) }
          : {}),
      };
      result = calculateGrowth(input);
    } catch (e) {
      error = e instanceof Error ? e.message : 'Referência inválida';
    }
  }
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-semibold">Avaliação do crescimento (OMS)</h2>
      <p className="text-sm text-muted-foreground">
        Tabelas oficiais OMS 2006/2007 incorporadas. Seleção automática por sexo, idade e posição; importação
        TXT/TSV continua opcional. Nenhuma extrapolação.
      </p>
      <div className="flex flex-wrap gap-3">
        <a
          target="_blank"
          rel="noreferrer"
          className="text-primary underline"
          href="https://www.who.int/tools/child-growth-standards"
        >
          OMS 2006 · 0–5 anos
        </a>
        <a
          target="_blank"
          rel="noreferrer"
          className="text-primary underline"
          href="https://www.who.int/tools/growth-reference-data-for-5to19-years"
        >
          OMS 2007 · 5–19 anos
        </a>
      </div>
      <p className="nw-hint">
        {age ? 'Idade calculada pelo cadastro, na data da consulta.' : 'Sem data de nascimento no cadastro.'}{' '}
        {known ? 'Sexo conforme o cadastro.' : 'Confira o sexo de referência.'}
        {weightHint && ' Peso — ' + weightHint.toLowerCase() + '.'}
        {heightHint && ' Altura — ' + heightHint.toLowerCase() + '.'}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
          Sexo de referência
          <select
            className={css}
            value={sex}
            onChange={(e) => {
              setSex(e.target.value as 'F' | 'M');
              setConfirmed(false);
            }}
          >
            <option value="F">Feminino</option>
            <option value="M">Masculino</option>
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
          Idade completa (meses)
          <Input
            type="number"
            min={0}
            max={228}
            value={months}
            onChange={(e) => {
              setMonths(e.target.value);
              setConfirmed(false);
            }}
          />
        </label>
        {standard === 'WHO2006' && (
          <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
            Idade em dias
            <Input
              type="number"
              value={days}
              onChange={(e) => {
                setDays(e.target.value);
                setConfirmed(false);
              }}
            />
          </label>
        )}
        <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
          Peso (kg)
          <Input type="number" value={weight} onChange={(e) => setWeight(e.target.value)} />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
          Comprimento/altura (cm)
          <Input type="number" value={height} onChange={(e) => setHeight(e.target.value)} />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
          Postura
          <select
            className={css}
            value={measurement}
            onChange={(e) => {
              setMeasurement(e.target.value as 'standing' | 'recumbent');
              setConfirmed(false);
            }}
          >
            <option value="standing">Em pé</option>
            <option value="recumbent">Deitado</option>
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
          Indicador
          <select
            className={css}
            value={indicator}
            onChange={(e) => {
              setIndicator(e.target.value as GrowthReference['indicator']);
              setFile('');
              setFileName('');
              setConfirmed(false);
            }}
          >
            <option value="bmi">IMC por idade</option>
            <option value="height">Comprimento/altura por idade</option>
            <option value="weight">Peso por idade</option>
            {standard === 'WHO2006' && (
              <>
                <option value="head">Perímetro cefálico por idade</option>
                <option value="weightLength">Peso por comprimento</option>
                <option value="weightHeight">Peso por altura</option>
                <option value="arm">Circunferência do braço por idade</option>
                <option value="triceps">Dobra tricipital por idade</option>
                <option value="subscapular">Dobra subescapular por idade</option>
              </>
            )}
          </select>
        </label>
        {['head', 'arm', 'triceps', 'subscapular'].includes(indicator) && (
          <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
            {['head', 'arm'].includes(indicator) ? 'Circunferência (cm)' : 'Dobra cutânea (mm)'}
            <Input
              type="number"
              value={extraMeasure}
              onChange={(e) => {
                setExtraMeasure(e.target.value);
                setConfirmed(false);
              }}
            />
          </label>
        )}
        <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
          Tabela LMS alternativa (TXT/TSV, até 1 MB)
          <input
            type="file"
            accept=".txt,.tsv"
            className={css}
            onChange={async (e) => {
              const selected = e.target.files?.[0];
              setConfirmed(false);
              setFile('');
              setFileName('');
              setProblem('');
              if (!selected) return;
              if (selected.size > 1000000) {
                setProblem('Arquivo muito grande.');
                return;
              }
              try {
                setFile(await selected.text());
                setFileName(selected.name);
              } catch {
                setProblem('Falha ao ler arquivo.');
              }
            }}
          />
        </label>
      </div>
      {fileName ? (
        <p className="text-sm break-all">
          Arquivo: {fileName}{' '}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setFile('');
              setFileName('');
              setConfirmed(false);
            }}
          >
            Voltar à tabela oficial
          </Button>
        </p>
      ) : (
        <p className="text-sm">Referência incorporada: {standard} · WHO anthro / anthroplus</p>
      )}
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        Conferi origem, indicador, versão {standard}, sexo e idade da tabela oficial e a elegibilidade da
        criança (incluindo ausência de edema quando aplicável).
      </label>
      {(error || problem) && (
        <p role="alert" className="text-sm text-destructive">
          {problem || error}
        </p>
      )}
      {result && (
        <div className="rounded-xl bg-muted p-3">
          <p>
            IMC: <strong>{result.bmi.toFixed(2)} kg/m²</strong>
          </p>
          <p>
            Escore-z: <strong>{result.z.toFixed(2)}</strong> · {result.standard}
          </p>
          {result.flag && (
            <p role="alert">Valor extremo: conferir medidas, referência e condições clínicas.</p>
          )}
        </div>
      )}
      <Button
        disabled={!result || !input}
        onClick={() => {
          if (input && result) void onSave(input);
        }}
      >
        Registrar avaliação pediátrica
      </Button>
      <p className="text-sm text-muted-foreground">
        A avaliação usa a linha exata da tabela selecionada, não extrapola idade e não gera diagnóstico ou
        prescrição. Os coeficientes utilizados são gravados com o resultado.
      </p>
    </section>
  );
}
