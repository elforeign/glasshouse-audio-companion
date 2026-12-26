/* Everything here is an observation made by the TV, including what it sends. */
var AudioReadings = (function () {
  'use strict';
  var en = {
    live:'Live', wait:'Checking…', manual:'Snapshot', offline:'Offline', missing:'No signal data',
    noAudio:'No audio reading', unavailable:'TV data unavailable', showing:'Reading the TV', noDetails:'Details unavailable',
    singular:'channel', plural:'channels',
    outputMissing:'Output unknown', details:'OK · Details', signal:'Signal', compare:'Compare', tracks:'Check track',
    input:'TV input', route:'Sound output', connection:'Return link', transmit:'TV reports sending',
    none:'Not reported', inactive:'Inactive', other:'Other output', unconfirmed:'Unconfirmed',
    field:'Field', pinned:'Pinned', latest:'Latest', pin:'Pin reading', clear:'Clear reading', codec:'Format',
    channels:'Channels', rate:'Rate', link:'Link', to:'Output', tx:'TV sends',
    expected:'Which soundtrack did you select?', refresh:'Refresh', close:'Close',
    sampled:'Read at ', reading:'Reading…', noRead:'No reading',
    intro:'These are TV readings. Check Audio In on your receiver to confirm what arrived.',
    partial:'Some apps hide the audio format. Start playback, refresh or check Audio In on the receiver.',
    failed:'Check that Glasshouse is running on its default port 8080, then select Refresh.',
    remember:'Pin a reading and refresh after a change. Closing this overlay clears the comparison.',
    recorded:'Arrows mark differences from the pinned reading. The comparison is kept only while this overlay is open.',
    need:'Waiting for a format', needAdvice:'Play the selected track, then refresh. The TV may leave some fields blank.',
    high:'High sample rate', highAdvice:'If PCM is silent, try switching off player sound effects and check for 48 kHz on its HDMI output.',
    object:'TV reports Dolby Atmos', objectAdvice:'Confirm Atmos on the receiver. This label alone cannot tell which speakers are playing.',
    checkObject:'Check Atmos at the receiver', checkAdvice:'The TV may omit the Atmos flag. For a disc, check the selected track and the player’s Dolby bitstream setting.',
    compressed:'Check the player’s decoder', compressedAdvice:'For a receiver that needs PCM, select PCM for DTS on the player and compare its HDMI output with Audio In.',
    noWidth:'Channel count unavailable', noWidthAdvice:'Check the player’s HDMI output and Audio In on the receiver. The TV did not report a channel count.',
    fewer:'Fewer channels than expected', fewerAdvice:'Compare the player’s HDMI channel count with Audio In. A player can reduce the channel count before the TV receives it.',
    extra:'More channels than expected', extraAdvice:'The player may pad or remix the output. A wider signal does not establish that the extra channels contain sound.',
    equal:'TV channel count matches', equalAdvice:'Check Audio In on the receiver. The channel count alone cannot confirm speaker placement or audibility.'
  };
  var es = {
    live:'En vivo', wait:'Consultando…', manual:'Captura', offline:'Sin conexión', missing:'Sin datos',
    noAudio:'Sin lectura de audio', unavailable:'Sin datos del TV', showing:'Consultando el TV', noDetails:'Sin detalles',
    singular:'canal', plural:'canales',
    outputMissing:'Sin datos de salida', details:'OK · Detalles', signal:'Señal', compare:'Comparar', tracks:'Ver pista',
    input:'Entrada del TV', route:'Salida de audio', connection:'Enlace de retorno', transmit:'El TV indica que envía',
    none:'Sin datos', inactive:'Inactivo', other:'Otra salida', unconfirmed:'Sin confirmar',
    field:'Dato', pinned:'Guardado', latest:'Actual', pin:'Fijar lectura', clear:'Borrar lectura', codec:'Formato',
    channels:'Canales', rate:'Frecuencia', link:'Enlace', to:'Salida', tx:'TV envía',
    expected:'¿Qué pista de audio elegiste?', refresh:'Actualizar', close:'Cerrar',
    sampled:'Lectura a las ', reading:'Consultando…', noRead:'Sin lectura',
    intro:'Estos datos proceden del TV. Confirma la señal recibida en la entrada de audio del receptor.',
    partial:'Algunas aplicaciones ocultan el formato. Inicia la reproducción, actualiza o revisa la entrada de audio del receptor.',
    failed:'Comprueba que Glasshouse esté activo en el puerto 8080 y pulsa Actualizar.',
    remember:'Fija una lectura y actualiza después de un cambio. La comparación se borra al cerrar el panel.',
    recorded:'Las flechas indican cambios desde la lectura guardada. La comparación se borra al cerrar el panel.',
    need:'Esperando el formato', needAdvice:'Reproduce la pista y actualiza. Es posible que el TV omita algunos datos.',
    high:'Frecuencia de muestreo alta', highAdvice:'Si no se oye el PCM, prueba a desactivar los efectos del reproductor y comprueba si la salida HDMI indica 48 kHz.',
    object:'El TV indica Dolby Atmos', objectAdvice:'Confirma Atmos en el receptor. La etiqueta no indica qué altavoces están sonando.',
    checkObject:'Comprueba Atmos en el receptor', checkAdvice:'El TV puede omitir la señal de Atmos. Si usas un disco, revisa la pista seleccionada y la salida bitstream de Dolby.',
    compressed:'Revisa el reproductor', compressedAdvice:'Si el receptor necesita PCM, elige PCM para DTS en el reproductor y compara su salida HDMI con la entrada de audio del receptor.',
    noWidth:'Sin datos de canales', noWidthAdvice:'Revisa la salida HDMI del reproductor y la entrada de audio del receptor. El TV no indicó cuántos canales hay.',
    fewer:'Menos canales de lo esperado', fewerAdvice:'Compara la salida HDMI del reproductor con la entrada de audio del receptor. El reproductor puede reducir los canales antes de llegar al TV.',
    extra:'Más canales de lo esperado', extraAdvice:'El reproductor podría rellenar o mezclar canales. Una señal más amplia no garantiza que los canales adicionales tengan sonido.',
    equal:'Coincide el número de canales', equalAdvice:'Comprueba la entrada del receptor. El número de canales no confirma la ubicación de los altavoces ni si se oyen.'
  };
  function language(pref, device) {
    return (pref === 'es' || (pref !== 'en' && /^es(-|_|$)/i.test(device || ''))) ? es : en;
  }
  function clean(s) {
    return typeof s === 'string' ? s.replace(/[\x00-\x1f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 60) : '';
  }
  function count(n, min, max) {
    return typeof n === 'number' && n >= min && n <= max && Math.floor(n) === n ? n : null;
  }
  function settings(data) {
    var v = data && data.ok === true && data.values || {};
    return {
      left: v.corner === 'left',
      seconds: v.seconds === '8' ? 8 : v.seconds === '30' ? 30 : 15,
      refresh: v.refresh !== false,
      language: v.language === 'es' || v.language === 'en' ? v.language : 'auto'
    };
  }
  function sample(data, video) {
    if (!data || data.ok !== true) return null;
    var src = data.source || {}, out = data.output || {}, rx = data.receiver || {};
    var sig = video && video.ok === true && video.signal || {};
    var hdmi = count(sig.hdmi, 1, 16), input = clean(sig.input);
    var arc = out.id === 'external_arc', link = rx.link;
    var active = arc && (link === 'ARC' || link === 'eARC');
    var codec = clean(src.codec), immersive = codec && clean(src.immersive);
    var label = immersive && codec.toLowerCase().indexOf(immersive.toLowerCase()) < 0 ? codec + ' · ' + immersive : codec;
    return {
      input: input || (hdmi ? 'HDMI ' + hdmi : ''),
      output: clean(out.name) || (arc ? 'HDMI ARC' : ''),
      link: active ? link : arc ? (link === 'inactive' ? 'inactive' : 'unconfirmed') : out.id ? 'other' : '',
      sent: active && codec ? clean(rx.format) : '',
      label: label, pcm: /^(?:l?pcm|linear pcm)\b/i.test(codec),
      atmos: /\batmos\b/i.test(label),
      count: codec ? count(src.channels, 1, 64) : null,
      rate: codec ? count(src.sampleRate, 8000, 768000) : null
    };
  }
  function advice(s, target) {
    if (!s || !s.label) return ['need', 'needAdvice'];
    if (target === 'atmos') return s.atmos ? ['object', 'objectAdvice'] : ['checkObject', 'checkAdvice'];
    if (!s.pcm) return ['compressed', 'compressedAdvice'];
    if (s.rate > 48000) return ['high', 'highAdvice'];
    if (!s.count) return ['noWidth', 'noWidthAdvice'];
    var n = target === 'dts71' ? 8 : 6;
    return s.count === n ? ['equal', 'equalAdvice'] : s.count < n ? ['fewer', 'fewerAdvice'] : ['extra', 'extraAdvice'];
  }
  function fields(s, t) {
    return {
      codec: s && s.label || '', channels: s && s.count ? String(s.count) : '',
      rate: s && s.rate ? (s.rate / 1000) + ' kHz' : '', to: s && s.output || '',
      link: s && s.link ? (s.link === 'eARC' || s.link === 'ARC' ? s.link : t[s.link]) : '',
      tx: s && s.sent || ''
    };
  }
  return { language:language, settings:settings, sample:sample, fields:fields, advice:advice };
}());
if (typeof module !== 'undefined' && module.exports) module.exports = AudioReadings;
