/**
 * Local HTML for the official IFrame API. Only the platform's public app identifier reaches YouTube.
 * The app draws its own timeline and transport, and drives the player through `folioCommand`.
 */
export function youtubeDocument(videoId, startSeconds, origin) {
  return `<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <style>html, body, #player { height: 100%; width: 100%; margin: 0; background: black }</style>
</head>
<body>
  <div id="player"></div>
  <script>
    var expected = ${JSON.stringify(videoId)};
    var player, timer;
    function post(data) {
      data.videoId = expected;
      window.ReactNativeWebView.postMessage(JSON.stringify(data));
    }
    function sample(state) {
      if (!player || !player.getVideoUrl) return;
      var actual;
      try { actual = new URL(player.getVideoUrl()).searchParams.get('v'); } catch (_) { return; }
      if (actual !== expected) {
        post({ otherVideo: true });
        return;
      }
      post({ state: state, position: player.getCurrentTime(), duration: player.getDuration(), rate: player.getPlaybackRate() });
    }
    window.folioCommand = function(name, value) {
      if (!player || !player.playVideo) return;
      if (name === 'play') player.playVideo();
      else if (name === 'pause') player.pauseVideo();
      else if (name === 'seek' && isFinite(value) && value >= 0) {
        player.seekTo(value, true);
        sample(player.getPlayerState());
      }
    };
    function onYouTubeIframeAPIReady() {
      player = new YT.Player('player', {
        videoId: expected, height: '100%', width: '100%',
        playerVars: { controls: 0, disablekb: 1, fs: 0, rel: 0, iv_load_policy: 3, autoplay: 1, playsinline: 1,
          origin: ${JSON.stringify(origin)}, start: ${Math.floor(Math.max(0, startSeconds || 0))} },
        events: {
          onReady: function() { post({ ready: true }); },
          onError: function(event) { clearInterval(timer); post({ error: event.data }); },
          onStateChange: function(event) {
            clearInterval(timer);
            sample(event.data);
            if (event.data === 1) timer = setInterval(function() { sample(player.getPlayerState()); }, 1000);
          }
        }
      });
    }
  </script>
  <script src="https://www.youtube.com/iframe_api"></script>
</body>
</html>`;
}
