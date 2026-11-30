import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { checkPositive, checkPowerFactor, collectChecks, formatNumber, powerFactorCorrection } from './calc';
import type { PfCorrectionResult, PhaseSystem } from './calc';
import { ChoiceGroup, NumberField, OrientativeNote, ResultList, focusFirstInvalid } from './ToolFields';
import type { ResultRow } from './ToolFields';

type FieldName = 'power' | 'pfCurrent' | 'pfTarget' | 'voltage' | 'frequency';

export default function PowerFactorCalculator() {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [system, setSystem] = useState<PhaseSystem>('tri');
  const [values, setValues] = useState<Record<FieldName, string>>({
    power: '',
    pfCurrent: '',
    pfTarget: '0,95',
    voltage: '',
    frequency: '60',
  });
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [result, setResult] = useState<{ r: PfCorrectionResult; system: PhaseSystem } | null>(null);

  const set = (name: FieldName) => (v: string) => setValues((prev) => ({ ...prev, [name]: v }));

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = collectChecks({
      power: checkPositive(values.power, 'la potencia activa'),
      pfCurrent: checkPowerFactor(values.pfCurrent, 'el factor de potencia actual'),
      pfTarget: checkPowerFactor(values.pfTarget, 'el factor de potencia deseado'),
      voltage: checkPositive(values.voltage, 'la tensión'),
      frequency: checkPositive(values.frequency, 'la frecuencia'),
    });
    let nextErrors: Partial<Record<FieldName, string>> = v.ok ? {} : v.errors;
    if (v.ok && v.values.pfTarget <= v.values.pfCurrent) {
      nextErrors = { pfTarget: 'El factor de potencia deseado debe ser mayor que el actual.' };
    }
    setErrors(nextErrors);
    if (!v.ok || Object.keys(nextErrors).length > 0) {
      setResult(null);
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    const r = powerFactorCorrection({
      system,
      powerKW: v.values.power,
      pfCurrent: v.values.pfCurrent,
      pfTarget: v.values.pfTarget,
      voltageV: v.values.voltage,
      frequencyHz: v.values.frequency,
    });
    setResult({ r, system });
  }

  let rows: ResultRow[] = [];
  if (result) {
    const { r } = result;
    rows = [
      { label: 'Banco de condensadores', value: `${formatNumber(r.bankKVAR)} kVAR`, main: true },
      ...(result.system === 'mono'
        ? [{ label: 'Capacitancia', value: `${formatNumber(r.capacitanceSingleUF ?? 0, 1)} µF`, main: true }]
        : [
            {
              label: 'Capacitancia por fase en estrella',
              value: `${formatNumber(r.capacitanceStarUF ?? 0, 1)} µF`,
              main: true,
            },
            {
              label: 'Capacitancia por fase en delta',
              value: `${formatNumber(r.capacitanceDeltaUF ?? 0, 1)} µF`,
              main: true,
            },
          ]),
      { label: 'Corriente antes', value: `${formatNumber(r.currentBeforeA)} A` },
      { label: 'Corriente después', value: `${formatNumber(r.currentAfterA)} A` },
      {
        label: 'Potencia reactiva antes → después',
        value: `${formatNumber(r.qBeforeKVAR)} → ${formatNumber(r.qAfterKVAR)} kVAR`,
      },
      {
        label: 'Potencia aparente antes → después',
        value: `${formatNumber(r.sBeforeKVA)} → ${formatNumber(r.sAfterKVA)} kVA`,
      },
    ];
  }

  return (
    <form ref={formRef} className="tools-form" noValidate onSubmit={onSubmit} aria-labelledby={`${uid}-title`}>
      <h2 id={`${uid}-title`} className="tools-section-title">
        Factor de potencia y corrección
      </h2>
      <p className="tools-intro">
        Calcula la potencia del banco de condensadores para pasar del factor de potencia actual al deseado, y la
        capacitancia equivalente.
      </p>

      <div className="tools-grid">
        <ChoiceGroup
          name={`${uid}-system`}
          legend="Sistema"
          value={system}
          onChange={setSystem}
          options={[
            { value: 'mono', label: 'Monofásico' },
            { value: 'tri', label: 'Trifásico' },
          ]}
        />
        <NumberField
          id={`${uid}-power`}
          label="Potencia activa"
          unit="kW"
          value={values.power}
          onChange={set('power')}
          error={errors.power}
        />
        <NumberField
          id={`${uid}-pfc`}
          label="Factor de potencia actual"
          hint="Entre 0 y 1, por ejemplo 0,75"
          value={values.pfCurrent}
          onChange={set('pfCurrent')}
          error={errors.pfCurrent}
        />
        <NumberField
          id={`${uid}-pft`}
          label="Factor de potencia deseado"
          hint="Mayor que el actual y como máximo 1"
          value={values.pfTarget}
          onChange={set('pfTarget')}
          error={errors.pfTarget}
        />
        <NumberField
          id={`${uid}-voltage`}
          label={system === 'tri' ? 'Tensión entre líneas' : 'Tensión'}
          unit="V"
          value={values.voltage}
          onChange={set('voltage')}
          error={errors.voltage}
        />
        <NumberField
          id={`${uid}-freq`}
          label="Frecuencia"
          unit="Hz"
          hint="En Colombia la red opera a 60 Hz"
          value={values.frequency}
          onChange={set('frequency')}
          error={errors.frequency}
        />
      </div>

      <div className="tools-actions">
        <button type="submit" className="btn btn-primary">
          Calcular corrección
        </button>
      </div>

      <div className="tools-output" role="status" aria-live="polite" aria-atomic="true">
        {result && (
          <div className="card tools-result-card">
            <h3 className="tools-result-title">Resultado</h3>
            <ResultList rows={rows} />
            <OrientativeNote>
              Resultado orientativo: no considera armónicos, resonancia, tolerancias ni la potencia comercial de los
              condensadores.
            </OrientativeNote>
          </div>
        )}
      </div>
    </form>
  );
}
