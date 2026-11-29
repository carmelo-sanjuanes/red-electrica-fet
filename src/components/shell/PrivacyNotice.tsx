// Aviso de privacidad (Ley 1581 de 2012 y Decreto 1377 de 2013, compilado en el Decreto 1074 de 2015).
// BORRADOR para revisión jurídica: el responsable, los canales y los plazos deben confirmarse con
// la oficina jurídica de la FET antes de publicar el servicio.

interface PrivacyNoticeProps {
  id?: string;
  /** Nivel del encabezado según dónde se muestre. */
  headingLevel?: 2 | 3;
}

export const PRIVACY_NOTICE_VERSION = 'borrador-2026-11';

export default function PrivacyNotice({ id = 'aviso-privacidad', headingLevel = 3 }: PrivacyNoticeProps) {
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <section id={id} className="privacy-notice" aria-labelledby={`${id}-title`}>
      <H id={`${id}-title`} className="privacy-title">
        Aviso de privacidad
      </H>
      <p className="privacy-draft">
        <strong>Borrador pendiente de revisión jurídica</strong> (versión {PRIVACY_NOTICE_VERSION}).
      </p>
      <p>
        <strong>Responsable:</strong> Fundación Escuela Tecnológica de Neiva «Jesús Oviedo Pérez» (FET), programa de
        Ingeniería Eléctrica, Neiva (Huila), Colombia.
      </p>
      <p>
        <strong>Datos que tratamos:</strong> nombre, correo, rol, titular profesional, organización, ubicación,
        habilidades y el contenido que publiques (publicaciones, mensajes, postulaciones e inscripciones).
      </p>
      <p>
        <strong>Finalidades:</strong> crear y administrar tu cuenta; mostrar tu perfil en el directorio de la comunidad;
        permitir mensajes, postulaciones a vacantes e inscripciones a cursos; moderar el contenido; y enviarte avisos
        sobre tu actividad. No vendemos tus datos ni los usamos para publicidad de terceros.
      </p>
      <p>
        <strong>Tus derechos:</strong> conocer, actualizar y rectificar tus datos; pedir prueba de esta autorización;
        ser informado sobre su uso; revocar la autorización o pedir la supresión cuando no exista un deber legal de
        conservarlos; y presentar quejas ante la Superintendencia de Industria y Comercio (SIC).
      </p>
      <p>
        <strong>Cómo ejercerlos:</strong> escribe al canal de protección de datos de la FET (por definir). Las consultas
        se responden en máximo 10 días hábiles y los reclamos en máximo 15 días hábiles.
      </p>
      <p>
        <strong>Datos sensibles y menores:</strong> no te pedimos datos sensibles. La comunidad es para mayores de 18
        años.
      </p>
    </section>
  );
}
