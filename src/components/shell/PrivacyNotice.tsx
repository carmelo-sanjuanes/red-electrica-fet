// Aviso de privacidad (Ley 1581 de 2012 y Decreto 1377 de 2013, compilado en el Decreto 1074 de 2015).
// BORRADOR para revisión jurídica. La comunidad es una iniciativa independiente: NO es un servicio
// oficial de la FET ni la FET administra los datos. El responsable y los canales deben confirmarse
// con quienes administren la comunidad antes de abrirla al público.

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
        <strong>Responsable:</strong> las personas que administran la Comunidad Eléctrica FET, una iniciativa
        independiente de estudiantes, egresados y profesionales del sector eléctrico.
      </p>
      <p>
        <strong>No es un sitio oficial:</strong> la Comunidad Eléctrica FET no pertenece a la Fundación Escuela
        Tecnológica de Neiva (FET) ni está administrada por ella. La FET no trata ni custodia los datos de esta
        comunidad.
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
        <strong>Cómo ejercerlos:</strong> escribe a los administradores de la comunidad (canal por definir). Las
        consultas se responden en máximo 10 días hábiles y los reclamos en máximo 15 días hábiles.
      </p>
      <p>
        <strong>Datos sensibles y menores:</strong> no te pedimos datos sensibles. La comunidad es para mayores de 18
        años.
      </p>
    </section>
  );
}
