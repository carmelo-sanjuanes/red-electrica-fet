import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { acPower, checkPositive, checkPowerFactor, collectChecks, formatNumber, ohmsLaw, parseDecimal } from './calc';
import type { AcPowerResult, OhmResult, PhaseSystem } from './calc';
import { ChoiceGroup, NumberField, OrientativeNote, ResultList, focusFirstInvalid } from './ToolFields';

type OhmField = 'voltage' | 'current' | 'resistance';

function OhmLawForm() {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<Record<OhmField, string>>({ voltage: '', current: '', resistance: '' });
  const [errors, setErrors] = useState<Partial<Record<OhmField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<(OhmResult & { missing: OhmField }) | null>(null);

  const set = (name: OhmField) => (v: string) => setValues((prev) => ({ ...prev, [name]: v }));
  const labels: Record<OhmField, string> = {
    voltage: 'la tensión',
    current: 'la corriente',
    resistance: 'la resistencia',
  };

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const filled = (Object.keys(values) as OhmField[]).filter((k) => values[k].trim() !== '');
    setResult(null);
    if (filled.length !== 2) {
      setErrors({});
      setFormError(
        'Escribe exactamente dos de los tres valores (tensión, corriente o resistencia) y deja vacío el que quieres calcular.',
      );
      return;
    }
    setFormError(null);
    const nextErrors: Partial<Record<OhmField, string>> = {};
    for (const k of filled) {
      const c = checkPositive(values[k], labels[k]);
      if (c.error) nextErrors[k] = c.error;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    const n = (k: OhmField) => (filled.includes(k) ? (parseDecimal(values[k]) ?? undefined) : undefined);
    const missing = (Object.keys(values) as OhmField[]).find((k) => !filled.includes(k)) ?? 'resistance';
    setResult({
      ...ohmsLaw({ voltageV: n('voltage'), currentA: n('current'), resistanceOhm: n('resistance') }),
      missing,
    });
  }

  return (
    <form ref={formRef} className="tools-subform" noValidate onSubmit={onSubmit} aria-labelledby={`${uid}-title`}>
      <h3 id={`${uid}-title`} className="tools-subtitle">
        Ley de Ohm (V = I × R)
      </h3>
      <p className="tools-intro">
        Escribe dos valores y deja vacío el que quieres calcular. También obtienes P = V × I.
      </p>
      {formError && (
        <p className="form-alert tools-form-alert" role="alert">
          {formError}
        </p>
      )}
      <div className="tools-grid">
        <NumberField
          id={`${uid}-v`}
          label="Tensión"
          unit="V"
          value={values.voltage}
          onChange={set('voltage')}
          error={errors.voltage}
        />
        <NumberField
          id={`${uid}-i`}
          label="Corriente"
          unit="A"
          value={values.current}
          onChange={set('current')}
          error={errors.current}
        />
        <NumberField
          id={`${uid}-r`}
          label="Resistencia"
          unit="Ω"
          value={values.resistance}
          onChange={set('resistance')}
          error={errors.resistance}
        />
      </div>
      <div className="tools-actions">
        <button type="submit" className="btn btn-primary">
          Calcular con ley de Ohm
        </button>
      </div>
      <div className="tools-output" role="status" aria-live="polite" aria-atomic="true">
        {result && (
          <div className="card tools-result-card">
            <h4 className="tools-result-title">Resultado</h4>
            <ResultList
              rows={[
                {
                  label: 'Tensión',
                  value: `${formatNumber(result.voltageV, 3)} V`,
                  main: result.missing === 'voltage',
                },
                {
                  label: 'Corriente',
                  value: `${formatNumber(result.currentA, 3)} A`,
                  main: result.missing === 'current',
                },
                {
                  label: 'Resistencia',
                  value: `${formatNumber(result.resistanceOhm, 3)} Ω`,
                  main: result.missing === 'resistance',
                },
                { label: 'Potencia disipada', value: `${formatNumber(result.powerW)} W` },
              ]}
            />
            <OrientativeNote />
          </div>
        )}
      </div>
    </form>
  );
}

type PowerField = 'voltage' | 'current' | 'pf';

function AcPowerForm() {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [system, setSystem] = useState<PhaseSystem>('mono');
  const [values, setValues] = useState<Record<PowerField, string>>({ voltage: '', current: '', pf: '1' });
  const [errors, setErrors] = useState<Partial<Record<PowerField, string>>>({});
  const [result, setResult] = useState<AcPowerResult | null>(null);

  const set = (name: PowerField) => (v: string) => setValues((prev) => ({ ...prev, [name]: v }));

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = collectChecks({
      voltage: checkPositive(values.voltage, 'la tensión'),
      current: checkPositive(values.current, 'la corriente'),
      pf: checkPowerFactor(values.pf),
    });
    if (!v.ok) {
      setErrors(v.errors);
      setResult(null);
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    setErrors({});
    setResult(acPower({ system, voltageV: v.values.voltage, currentA: v.values.current, pf: v.values.pf }));
  }

  return (
    <form ref={formRef} className="tools-subform" noValidate onSubmit={onSubmit} aria-labelledby={`${uid}-title`}>
      <h3 id={`${uid}-title`} className="tools-subtitle">
        Potencia monofásica y trifásica
      </h3>
      <p className="tools-intro">
        Monofásico: S = V × I. Trifásico equilibrado: S = √3 × V<sub>L</sub> × I. Luego P = S × FP.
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
          id={`${uid}-v`}
          label={system === 'tri' ? 'Tensión entre líneas' : 'Tensión'}
          unit="V"
          value={values.voltage}
          onChange={set('voltage')}
          error={errors.voltage}
        />
        <NumberField
          id={`${uid}-i`}
          label="Corriente de línea"
          unit="A"
          value={values.current}
          onChange={set('current')}
          error={errors.current}
        />
        <NumberField
          id={`${uid}-pf`}
          label="Factor de potencia"
          hint="Entre 0 y 1; usa 1 para cargas resistivas"
          value={values.pf}
          onChange={set('pf')}
          error={errors.pf}
        />
      </div>
      <div className="tools-actions">
        <button type="submit" className="btn btn-primary">
          Calcular potencia
        </button>
      </div>
      <div className="tools-output" role="status" aria-live="polite" aria-atomic="true">
        {result && (
          <div className="card tools-result-card">
            <h4 className="tools-result-title">Resultado</h4>
            <ResultList
              rows={[
                { label: 'Potencia activa (P)', value: `${formatNumber(result.activeW)} W`, main: true },
                { label: 'Potencia aparente (S)', value: `${formatNumber(result.apparentVA)} VA` },
                { label: 'Potencia reactiva (Q)', value: `${formatNumber(result.reactiveVAR)} VAR` },
              ]}
            />
            <OrientativeNote />
          </div>
        )}
      </div>
    </form>
  );
}

export default function OhmPowerCalculator() {
  return (
    <section className="tools-form" aria-labelledby="tools-ohm-title">
      <h2 id="tools-ohm-title" className="tools-section-title">
        Potencia y corriente
      </h2>
      <OhmLawForm />
      <AcPowerForm />
    </section>
  );
}
