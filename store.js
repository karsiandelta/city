// Capa de datos. Ahora mismo guarda todo en el navegador (localStorage),
// así que cada navegador tiene su propia ciudad. Para que todos los
// jugadores compartan la misma ciudad, basta con sustituir estas dos
// funciones por llamadas a un servidor o base de datos online.
const Store = {
  CLAVE: 'ciudad-barrios-v1',

  async cargar() {
    try {
      const texto = localStorage.getItem(this.CLAVE);
      return texto ? JSON.parse(texto) : null;
    } catch (e) {
      return null;
    }
  },

  async guardar(estado) {
    try {
      localStorage.setItem(this.CLAVE, JSON.stringify(estado));
    } catch (e) {
      // Sin almacenamiento disponible: la partida dura lo que dure la pestaña.
    }
  },
};
