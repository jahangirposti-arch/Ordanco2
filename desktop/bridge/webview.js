import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { windows } from './windows.js';

/**
 * react-native-webview, on Windows, for the one page the app shows in it: YouTube's player. The page comes from the other
 * process (desktop/main/embed.js) and both talk by messages, as a page of the app cannot reach into it.
 */
const talk = `<style>html, body { overflow: hidden }</style>
<script>
  window.ReactNativeWebView = { postMessage: function (text) { parent.postMessage({ ondarco: text }, '*'); } };
  addEventListener('message', function (event) {
    if (event.source === parent && event.data && event.data.command && window.folioCommand) folioCommand(event.data.command, event.data.value);
  });
</script>`;

export function WebView({ ref, source, onMessage, onError, containerStyle }) {
  const frame = useRef(null);
  const [address, setAddress] = useState(null);
  const latest = useRef({ onMessage, onError });
  useEffect(() => { latest.current = { onMessage, onError }; });
  useImperativeHandle(ref, () => ({
    // The app only writes one kind of line: folioCommand("name", value).
    injectJavaScript(code) {
      const [, command, value] = /folioCommand\("(\w+)",(.*?)\); true;$/.exec(code) ?? [];
      if (command) frame.current?.contentWindow?.postMessage({ command, value: JSON.parse(value) }, '*');
    },
  }), []);
  useEffect(() => {
    let active = true;
    const base = source.baseUrl.replace(/\/$/, '');
    windows.embed(source.html.replace('<body>', '<body>' + talk), base).then(url => { if (active) setAddress(url); }, () => { if (active) latest.current.onError?.(); });
    const receive = event => {
      if (event.source === frame.current?.contentWindow && typeof event.data?.ondarco === 'string') latest.current.onMessage?.({ nativeEvent: { data: event.data.ondarco } });
    };
    window.addEventListener('message', receive);
    return () => {
      active = false;
      window.removeEventListener('message', receive);
    };
  }, [source]);
  return (
    <View style={[StyleSheet.absoluteFill, containerStyle]}>
      {address ? React.createElement('iframe', { ref: frame, src: address, title: 'Reproductor de YouTube', allow: 'autoplay; encrypted-media',
        style: { width: '100%', height: '100%', border: 0 } }) : null}
    </View>
  );
}
