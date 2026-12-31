package fm.folio.glass

/** The outline of a pane: how far a point is from it (less than nothing inside) and which way is out. */
private const val SHAPE = """
float rimAt(float2 p, float2 mid, float r) {
  float2 q = abs(p) - mid + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}
float2 away(float2 p, float2 mid, float r) {
  float2 q = abs(p) - mid + r;
  float2 s = float2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
  float2 m = max(q, 0.0);
  float l = length(m);
  if (l > 0.001) return s * m / l;
  return q.x > q.y ? float2(s.x, 0.0) : float2(0.0, s.y);
}
"""

/** What makes words legible on whatever passes behind: by night no light gets past the limit, and by day no shadow does. */
private const val TONE = """
float heldBack(float much, float start, float most) {
  float room = max(most - start, 0.001);
  return min(much, start) + room * (1.0 - exp(-max(much - start, 0.0) / room));
}
float3 toned(float3 c, float strong, float noon, float start, float most) {
  float3 weight = float3(0.2126, 0.7152, 0.0722);
  c = clamp(mix(float3(dot(c, weight)), c, strong), 0.0, 1.0);
  float y = clamp(dot(c, weight), 0.0, 1.0);
  float3 byNight = c * (heldBack(y, start, most) / max(y, 0.001));
  float3 byDay = 1.0 - (1.0 - c) * (heldBack(1.0 - y, start, most) / max(1.0 - y, 0.001));
  return mix(byNight, byDay, noon);
}
float grain(float2 at) { return (fract(sin(dot(at, float2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; }
"""

/**
 * A pane of glass. It is flat in the middle, where the page is only out of focus, and curved at its rim, where what is behind bends
 * as in a drop: near the edge one sees what is further in, squeezed and turned round. The light comes from above, on the left, runs
 * along the rim and leaves on the other side.
 */
internal const val LENS = """
uniform shader page;
uniform float2 size;
uniform float air;
uniform float radius;
uniform float unit;
uniform float depth;
uniform float bend;
uniform float fringe;
uniform float vivid;
uniform float day;
uniform float hold;
uniform float limit;
uniform float shine;
uniform float zoom;
layout(color) uniform half4 tint;
layout(color) uniform half4 rim;
$SHAPE
$TONE
half4 main(float2 at) {
  float2 mid = size * 0.5;
  float2 p = at - air - mid;
  float d = rimAt(p, mid, radius);
  float inside = clamp(0.5 - d, 0.0, 1.0);
  if (inside <= 0.0) return half4(0.0);

  float2 n = away(p, mid, min(radius * 1.5, min(mid.x, mid.y)));
  float curve = depth > 0.0 ? clamp(1.0 + d / depth, 0.0, 1.0) : 0.0;
  float pull = (1.0 - sqrt(max(1.0 - curve * curve, 0.0))) * bend;
  float2 to = air + mid + (p - n * pull) / zoom;
  float3 c = page.eval(to).rgb;
  if (fringe > 0.0 && pull > 0.5) {
    c.r = page.eval(to - n * pull * fringe).r;
    c.b = page.eval(to + n * pull * fringe).b;
  }
  c = toned(c, vivid, day, hold, limit);
  c = mix(c, tint.rgb, tint.a);

  // Where the light comes in the rim is bright, where it leaves a little less, and at the sides it all but goes out.
  float facing = dot(n, float2(-0.5, -0.866));
  float hairline = smoothstep(unit * 1.15, 0.0, abs(d + unit * 0.55));
  float lit = 0.16 + 0.84 * pow(max(facing, 0.0), 1.6) + 0.5 * pow(max(-facing, 0.0), 2.2);
  // The thickness of the pane, just inside the rim, and the light that falls on its upper half.
  float body = exp(min(d, 0.0) / (unit * 5.0));
  float fall = clamp(0.5 - p.y / size.y, 0.0, 1.0);
  float bright = hairline * lit + body * (0.10 * max(facing, 0.0) + 0.05 * max(-facing, 0.0)) + fall * fall * 0.05;
  c = mix(c, rim.rgb, clamp(bright * shine * rim.a, 0.0, 1.0));
  return half4(half3(clamp(c + grain(at), 0.0, 1.0)), 1.0) * inside;
}
"""

/**
 * The page as it goes out of sight under the edge of the screen: more and more out of focus and in the colour of the page, and never
 * with a line where it starts. It goes twice over what is behind, once down (`way` 0, 1) and once across, which is when it is toned.
 */
internal const val MIST = """
uniform shader page;
uniform float2 size;
uniform float2 way;
uniform float blur;
uniform float foot;
uniform float last;
uniform float day;
uniform float hold;
uniform float limit;
layout(color) uniform half4 tint;
$TONE
half4 main(float2 at) {
  float on = clamp(foot > 0.5 ? at.y / size.y : 1.0 - at.y / size.y, 0.0, 1.0);
  float soft = on * on * (3.0 - 2.0 * on);
  float wide = max(blur * soft, 0.01);
  float3 sum = page.eval(at).rgb;
  float weights = 1.0;
  for (int i = 1; i <= 12; i++) {
    float x = float(i) * 0.24;
    float w = exp(-0.5 * x * x);
    float2 off = way * x * wide;
    sum += (page.eval(clamp(at + off, float2(0.5), size - 0.5)).rgb + page.eval(clamp(at - off, float2(0.5), size - 0.5)).rgb) * w;
    weights += 2.0 * w;
  }
  float3 c = sum / weights;
  if (last < 0.5) return half4(half3(c), 1.0);
  c = mix(c, toned(c, 1.15, day, hold, limit), soft);
  c = mix(c, tint.rgb, tint.a * soft);
  return half4(half3(clamp(c + grain(at), 0.0, 1.0)), 1.0) * smoothstep(0.0, 0.34, on);
}
"""
