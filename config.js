// Conexión con Supabase. La clave "publishable" es pública por diseño:
// solo permite lo que autorizan los permisos definidos en supabase/schema.sql.
const SUPABASE_URL = 'https://bwnndzchxjxuglhegefg.supabase.co';
const SUPABASE_KEY = 'sb_publishable_oacN6q3nY2URewuLr_5d7A_URjCF222';

// Oro: la moneda de la personalización especial. Solo se consigue viendo
// anuncios o comprando paquetes. Mientras no se rellene esto, el juego
// muestra esas dos opciones como "Próximamente".
const ORO = {
  // Anuncios con premio. Debe ser una función que muestre un anuncio y
  // devuelva (o resuelva) true solo si el jugador lo ha visto entero.
  // Ejemplo: anuncio: () => miRedDeAnuncios.mostrarConPremio()
  anuncio: null,
  // Paquetes de pago. "enlace" es la página de cobro de cada paquete (por
  // ejemplo, un Payment Link de Stripe). El juego le añade el identificador
  // del jugador (?client_reference_id=...) para saber a quién abonar el oro.
  paquetes: [
    { oro: 100, precio: '0,99 €', enlace: '' },
    { oro: 550, precio: '4,99 €', enlace: '' },
    { oro: 1200, precio: '9,99 €', enlace: '' },
  ],
};
