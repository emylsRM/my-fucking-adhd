// Applica subito l'ultimo tema usato su questo dispositivo, prima che la pagina compaia
// (niente lampo del tema predefinito). Dopo l'accesso vale quello salvato nel profilo.
try {
  var t = localStorage.getItem('mfa_theme');
  if (t && /^[a-z]+$/.test(t)) document.documentElement.setAttribute('data-theme', t);
} catch (e) { /* archivio non disponibile */ }
