// Sin React: lo usa app/layout.tsx (servidor) para poner el modo accesible en <html> antes de pintar.
export const A11Y_KEY = "pruebatelo.a11y";

// Corre en <head> para que la página no "salte" al cargar con el modo accesible activado.
export const A11Y_SCRIPT = `(function(){try{
var p=JSON.parse(localStorage.getItem("${A11Y_KEY}")||"{}"),d=document.documentElement.dataset;
if(p.text&&p.text!=="normal")d.texto=p.text;if(p.bigControls)d.controles="grandes";
if(p.highContrast)d.contraste="alto";if(p.reduceMotion)d.movimiento="reducido";
}catch(e){}})();`;
