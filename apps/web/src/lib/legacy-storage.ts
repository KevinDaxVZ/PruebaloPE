// La marca se llamaba "Vestidor": pasa el avatar, la bolsa, el probador y el aviso de cookies guardados con el
// prefijo antiguo al nuevo. Corre en <head>, antes de que la web lea el navegador. Se puede quitar en unos meses.
export const LEGACY_STORAGE_SCRIPT = `(function(){try{
[localStorage,sessionStorage].forEach(function(s){
  var old=[];for(var i=0;i<s.length;i++){var k=s.key(i);if(k&&k.indexOf("vestidor.")===0)old.push(k);}
  old.forEach(function(k){var n="pruebatelo."+k.slice(9);if(s.getItem(n)===null)s.setItem(n,s.getItem(k));s.removeItem(k);});
});
var m=document.cookie.match(/(?:^|; )vestidor_consent=(all|essential)/);
if(m){document.cookie="pruebatelo_consent="+m[1]+"; Max-Age=31536000; Path=/; SameSite=Lax";document.cookie="vestidor_consent=; Max-Age=0; Path=/";}
}catch(e){}})();`;
