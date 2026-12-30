import * as THREE from 'three'

/** Values shared by every material on the figure. */
export const makeUniforms = () => ({
  uMix: { value: 0 }, uFlex: { value: 0 }, uBreath: { value: 0 },
  uSkin: { value: new THREE.Color('#935f42') }, uHair: { value: new THREE.Color('#111') }, uBeard: { value: 0 }, uFem: { value: 0 }, uAge: { value: 0 },
  uTint: { value: new THREE.Vector2(0, 0) }, uGlow: { value: 0 }, uDef: { value: 0.5 }, uOutfit: { value: 0 },
  /** 1 for the exercise mannequin: plain matte skin without any human detail */
  uPlain: { value: 0 },
})
export type FigureUniforms = ReturnType<typeof makeUniforms>

const NOISE = /* glsl */ `
float h31(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 bump(vec3 n, vec3 p, float h, float k){ vec3 sx=dFdx(p), sy=dFdy(p), r1=cross(sy,n), r2=cross(n,sx); float det=dot(sx,r1);
  vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*n-k*g); }`

/**
 * Garments are cut from a body-hugging layer with signed distances in the reference pose (decimetres),
 * so hems stay crisp and follow every body shape. > 0 is inside.
 */
const GARMENTS = /* glsl */ `
uniform float uOutfit;
float shortsSdf(vec3 p){
  float hem = uOutfit > 3.5 ? p.y + 1.02 + .13*cos((abs(p.x)-1.2)*1.7) + .3*(1.-smoothstep(.1,.55,abs(p.x))) : uOutfit > 2.5 ? p.y + .75 : p.y + 2.28 + .06*cos((abs(p.x)-1.4)*2.2);
  return min(min(2.12 + .05*cos(p.x*1.6) - p.y, hem), 2.9 - abs(p.x));
}
float topSdf(vec3 p){
  if (uOutfit < .5 || uOutfit > 3.5) return -1.;
  float ax = abs(p.x), hem, neck, sleeve, fr = smoothstep(-.5,.5,p.z);
  if (uOutfit > 2.5) { hem = p.y - 3.5; neck = length(vec2(ax, min(p.y-6.35,0.)*.72)) - 1.0; sleeve = 1.62 - ax + .16*max(0., 4.6-p.y); }
  else if (uOutfit > 1.5) { hem = p.y - 1.35; neck = length(vec2(ax, min(p.y-6.45,0.)*mix(1.5,1.,fr))) - .84; sleeve = ax < 1.85 ? 1. : 1.55 - dot(vec2(ax-1.86, p.y-5.6), normalize(vec2(.74,-.67))); }
  else { hem = p.y - 1.35; neck = length(vec2(ax, min(p.y-6.45,0.)*mix(1.1,.72,fr))) - .98; sleeve = 1.62 - ax + .14*max(0., 5.-p.y); }
  return min(min(min(hem, neck), sleeve), 7. - p.y);
}`

const MORPH_PARS = /* glsl */ `attribute vec3 aPosB, aNorB, aRef; attribute vec2 aFx; uniform float uMix, uFlex, uBreath; varying vec3 vRef; varying float vGl;`
/** Between two saved shapes, plus breathing and the working muscle tightening. */
const morphVertex = (s: string) => s
  .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mix(normal, aNorB, uMix));\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif')
  .replace('#include <begin_vertex>', `vec3 transformed = mix(position, aPosB, uMix); vRef = aRef; vGl = aFx.x;
    float chestM = smoothstep(3.0,4.6,aRef.y)*(1.-smoothstep(5.2,6.2,aRef.y))*(1.-smoothstep(1.4,2.1,abs(aRef.x)))*smoothstep(-.4,.9,aRef.z);
    transformed += normalize(mix(normal, aNorB, uMix)) * (chestM*uBreath*.007 + aFx.x*uFlex*.0075);`)

/** Working muscles glow like hot metal: deep red-orange at the rim, bright orange where the muscle faces you. */
const HEAT = /* glsl */ `
#define heat(g, face, form) ((mix(vec3(.26,.022,.0), vec3(.80,.195,.008), pow(face, 2.)*(g))*(form) + vec3(.34,.21,.05)*pow((g)*(face), 7.)*(form))*(g)*.78)
`

/** Light bleeds into skin, red furthest. Fine bumps only affect the shine. */
const SKIN_LIGHT = THREE.ShaderChunk.lights_physical_pars_fragment
  .replace('reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );', `
    float rawNL = dot(gSoftN, directLight.direction); vec3 bleed = mix(vec3(.30,.15,.10), vec3(.07), uPlain);
    vec3 soft = saturate((rawNL + bleed) / (1. + bleed)); soft *= mix(soft, vec3(1.), .55 - .15*uPlain);
    reflectedLight.directDiffuse += soft * directLight.color * diffuseBRDF * ( 1.0 - F );`)
if (!SKIN_LIGHT.includes('gSoftN')) console.warn('three.js changed its lighting code: skin falls back to standard shading')

export function patchBody(m: THREE.MeshPhysicalMaterial, u: FigureUniforms) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = morphVertex(s.vertexShader).replace('#include <common>', `#include <common>\n${MORPH_PARS} attribute vec2 aStat; varying vec2 vStat;`).replace('#include <fog_vertex>', '#include <fog_vertex>\nvStat = aStat;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRef; varying float vGl; varying vec2 vStat; vec3 gSoftN; float gOil, gAO;
        uniform vec3 uSkin, uHair; uniform float uBeard, uGlow, uDef, uFem, uAge, uPlain; uniform vec2 uTint; ${NOISE} ${GARMENTS}
        float scalp(vec3 p){ float zz=p.z-.263, a=smoothstep(.24,.56,zz), b=smoothstep(-.75,-.2,zz);
          return (p.y - mix(mix(7.415,8.015,b), 8.585-.05*clamp(abs(p.x)-.3,0.,1.), a) + .24*exp(-pow((zz-.18)/.13,2.)))/.16; }`)
      .replace('#include <lights_physical_pars_fragment>', SKIN_LIGHT)
      .replace('#include <color_fragment>', `
        float ax = abs(vRef.x), inG = max(shortsSdf(vRef) - (uPlain > .5 ? .20 : .04), topSdf(vRef) - .05);
        if (inG > 0. || (uPlain < .5 && vRef.y < -7.34)) discard;
        vec3 sk = mix(vec3(dot(uSkin, vec3(.3,.6,.1))), uSkin, .84)*1.10; float lum = dot(sk, vec3(.3,.6,.1)), px = length(fwidth(vRef));
        float face = smoothstep(6.75,7.1,vRef.y), front = smoothstep(.55,1.0,vRef.z)*face, n1 = vnoise(vRef*2.1), n2 = vnoise(vRef*7.), n3 = vnoise(vRef*31.);
        // tone: blood near the surface, tanned uppers, a little unevenness
        sk *= mix(vec3(1.), vec3(1.04,.95,.93), smoothstep(.45,.8,n1)*.6);
        sk *= .95 + .10*n2; sk *= 1. - .05*(n3-.5)*smoothstep(.12,.03,px);
        float blush = exp(-pow(length((vRef.xy-vec2(sign(vRef.x)*.40,7.76))*vec2(1.,1.25))/.17,2.)) + .9*exp(-pow(length(vRef.xy-vec2(0.,7.66))/.12,2.));
        sk = mix(sk, sk*vec3(1.05,.84,.80), clamp(blush,0.,1.)*front*.55);
        sk = mix(sk, sk*vec3(1.05,.82,.78), smoothstep(.3,.1,length(vRef-vec3(sign(vRef.x)*3.72,3.72,-.12)))*.5);
        // creases between muscles and hidden places
        float cr = (vStat.y-.5)*2.; gAO = vStat.x;
        sk *= 1. - clamp(-cr,0.,1.)*uDef*.42; sk *= 1. + clamp(cr,0.,1.)*uDef*.10;
        sk = mix(sk*vec3(.70,.54,.48), sk, smoothstep(.0,.75,gAO));
        // nipples
        float nd = length(vec3(ax,vRef.yz)-vec3(1.0,4.29,1.34)); sk = mix(sk, sk*vec3(.70,.50,.46), smoothstep(.155,.10,nd)*(1.-uFem));
        // lips
        float lt = clamp(ax/.24,0.,1.), up = 7.412 - .014*exp(-pow(ax/.03,2.)) - .094*pow(lt,2.4), dn = 7.198 + .112*pow(lt,2.6);
        float lip = smoothstep(-.004,.016,up-vRef.y)*smoothstep(-.004,.022,vRef.y-dn)*step(ax,.245)*step(1.0,vRef.z);
        sk = mix(sk, mix(sk*vec3(.92,.60,.58), vec3(.50,.20,.18), .12+.14*uFem), lip*(.72+.2*uFem));
        sk *= 1. - .45*lip*exp(-pow((vRef.y-7.316)/.012,2.));
        // eyes: lash line and lid shadow
        vec2 ec = (vec2(ax,vRef.y)-vec2(.312,8.018))/vec2(.122,.040); float er = length(ec);
        float lid = exp(-pow((er-1.05)/.16,2.))*step(1.,vRef.z);
        sk = mix(sk, vec3(.035,.02,.016), lid*mix(.10,.74,smoothstep(-.1,.6,ec.y))*mix(.8,1.15,uFem));
        sk *= 1. - .24*exp(-pow((er-1.6)/.6,2.))*step(1.,vRef.z);
        // brows, drawn hair by hair
        float bs = (ax-.105)/.37, bc = 8.178 + .072*sin(clamp(bs,0.,1.)*2.15) - .040*bs + .012*uFem, bw = .036*(1.-.62*smoothstep(.25,1.,bs))*mix(1.,.72,uFem);
        float bd = (vRef.y-bc)/bw, hairs = vnoise(vec3(ax*46.-vRef.y*62., (vRef.y+ax*.35)*16., 3.)), brow = smoothstep(1.15,.35,abs(bd)+.35*(hairs-.5))*smoothstep(-.03,.10,bs)*smoothstep(1.03,.84,bs)*step(.8,vRef.z);
        sk = mix(sk, uHair*.35+vec3(.012,.008,.006), brow*(.50+.45*smoothstep(.25,.7,hairs)));
        // beard shadow
        float cheek = 7.46 + .50*smoothstep(.36,.80,ax), jaw = smoothstep(cheek+.05,cheek-.13,vRef.y+(n3-.5)*.05)*smoothstep(6.72,6.98,vRef.y)*smoothstep(-.12,.34,vRef.z);
        float must = exp(-pow((vRef.y-7.475)/.055,2.))*smoothstep(.36,.24,ax)*step(1.2,vRef.z);
        float bm = (1.-smoothstep(.69,.76,ax))*clamp(max(jaw,must)*(1.-lip)*(1.-.8*exp(-pow(ax/.13,2.)-pow((vRef.y-7.165)/.04,2.))),0.,1.)*(1.-uFem);
        float dots = smoothstep(.35,.75,vnoise(vRef*58.));
        float strands = smoothstep(.22,.70,vnoise(vec3(vRef.x*74.+vRef.y*9.,vRef.y*17.,vRef.z*74.))), full = smoothstep(.6,.9,uBeard);
        sk = mix(sk, sk*vec3(.80,.80,.84), bm*.35); sk = mix(sk, uHair*.55+.012, smoothstep(.0,.55,bm)*mix(bm,1.,full)*uBeard*mix(.72,mix(.55+.45*dots,.70+.30*strands,full),smoothstep(.10,.03,px)));
        // scalp under the hair
        float sc = scalp(vRef); float grade = mix(uTint.y,uTint.x,smoothstep(.12,.62,vRef.y-8.035));
        float cover = smoothstep(-.35,.25,sc+(n3-.5)*.45)*grade*step(6.9,vRef.y)*(1.-smoothstep(.70,.80,ax)*step(vRef.y,8.2));
        sk = mix(sk, uHair*.45+.008, cover*(.965+.035*dots));
        gOil = .5*front + .25*smoothstep(4.,5.8,vRef.y);
        // socks
        float sock = smoothstep(-6.42,-6.44,vRef.y); float rib = .5+.5*sin(atan(vRef.z-.1,ax-1.95)*46.);
        sk = mix(sk, vec3(.74)*(.86+.14*rib), sock); gOil *= (1.-sock)*(1.-cover);
        // knuckles and nails stay simple; age greys the tone slightly
        sk = mix(sk, vec3(dot(sk,vec3(.3,.6,.1)))*vec3(1.05,1.,.96), uAge*.22);
        // the mannequin keeps only its form: creases between muscles and soft shade in hidden places
        if (uPlain > .5) { sk = uSkin*(.985+.03*n1); sk *= 1. - clamp(-cr,0.,1.)*uDef*.42; sk *= 1. + clamp(cr,0.,1.)*uDef*.06; sk *= mix(.62, 1., smoothstep(.0,.75,gAO)); gOil = 0.; cover = 0.; sock = 0.; bm = 0.; n2 = .5; }
        diffuseColor.rgb = sk;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness - .13*gOil + .12*(n2-.5) + .42*cover + .35*sock + .2*bm*uBeard;`)
      .replace('#include <normal_fragment_maps>', `gSoftN = normal;
        float pore = (vnoise(vRef*44.)*.6 + vnoise(vRef*vec3(19.,27.,19.))*.8)*smoothstep(.10,.02,px);
        normal = bump(normal, -vViewPosition, pore, .00016*(1.-sock)*(1.-uPlain));`)
      .replace('#include <aomap_fragment>', `
        float occ = smoothstep(.02,.92,gAO); vec3 aoc = pow(vec3(occ), vec3(.75,1.05,1.12)); reflectedLight.indirectDiffuse *= aoc; reflectedLight.indirectSpecular *= occ*occ; reflectedLight.directDiffuse *= mix(vec3(1.),aoc,.55); reflectedLight.directSpecular *= mix(1.,occ,.75);`)
      .replace('#include <emissivemap_fragment>', `
        ${HEAT}
        float gl = smoothstep(.06,.86,vGl)*uGlow; vec3 hot = heat(gl, saturate(dot(normalize(gSoftN), normalize(vViewPosition))), .80 + .75*clamp(cr,-1.,1.)*uDef);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46,.075,.008), 1.-pow(1.-gl, 7.)); totalEmissiveRadiance += hot;`)
  }
}

/** Shared by the visible cloth and its shadow, so hems cast the right shape. */
const CLOTH_VERTEX = /* glsl */ `
  float isTop = step(1.9, aRef.y)*step(.5, uOutfit), tight = step(2.5, uOutfit);
  float down = smoothstep(1.7,-2.2,aRef.y), leg = 1. - isTop;
  float ang = atan(aRef.z-.05, abs(aRef.x)-1.2);
  float fold = sin(ang*5.+aRef.y*.9)*.5 + sin(ang*9.-aRef.y*1.7+1.3)*.35;
  float puff = mix(.003, .0012 + leg*smoothstep(2.0,1.3,aRef.y)*(.0093+.021*down*down + fold*.0045*down) + (1.-leg)*(.0073+.010*smoothstep(4.2,1.4,aRef.y)+fold*.0018), 1.-tight) + step(3.5, uOutfit)*.0044;
  puff = mix(.0012, puff, mix(1., smoothstep(-.02,.55,length(vec2(aRef.x,min(aRef.y-6.45,0.)*.9)) - .92), isTop)); // collars lie on the skin
  transformed += normalize(mix(normal, aNorB, uMix)) * puff;`

export function patchCloth(m: THREE.MeshPhysicalMaterial, u: FigureUniforms) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = morphVertex(s.vertexShader).replace('#include <common>', `#include <common>\n${MORPH_PARS} uniform float uOutfit;`).replace('#include <morphtarget_vertex>', `#include <morphtarget_vertex>\n${CLOTH_VERTEX}`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRef; varying float vGl; uniform float uGlow; float gFold, gHot; ${NOISE} ${GARMENTS}`)
      .replace('#include <color_fragment>', `
        float a = shortsSdf(vRef), b = topSdf(vRef), ax = abs(vRef.x), px = length(fwidth(vRef));
        if (max(a,b) < 0.) discard;
        bool top = b > 0. && (uOutfit > 2.5 || vRef.y > 1.35); bool under = b > 0. && a > 0.;
        vec3 col; float weave = (sin(vRef.x*230.+vRef.z*160.)*sin(vRef.y*240.))*smoothstep(.0085,.004,px);
        gFold = vnoise(vRef*vec3(2.6,1.1,2.6)+3.)*1.2 + vnoise(vRef*vec3(6.5,2.4,6.5))*.55;
        if (top) {
          col = uOutfit > 2.5 ? vec3(.030,.031,.034) : vec3(.235,.24,.25);
          float seam = smoothstep(.058,.045,b); col = mix(col, uOutfit > 2.5 ? vec3(.42,.010,.018) : col*.62, seam*.9);
        } else {
          col = vec3(.026,.027,.030);
          float wb = smoothstep(1.78,1.84,vRef.y); col = mix(col, vec3(.055)*(.8+.4*step(.5,fract(vRef.y*14.))), wb);
          float side = smoothstep(.17,.15,abs(vRef.z-.03))*step(1.2,ax)*(1.-wb)*step(uOutfit,2.5); col = mix(col, vec3(.50,.010,.018), side);
          col *= 1. - .5*smoothstep(.012,.0,abs(a-.10))*(1.-wb);
        }
        col *= 1. + .16*weave; col *= top ? .93 + .09*gFold : .62 + .52*gFold;
        gHot = smoothstep(.22,.7,vGl)*uGlow*.58; col = mix(col, vec3(.40,.070,.008)*(.7+.45*gFold), gHot*.88);
        if (!gl_FrontFacing) col *= .25;
        diffuseColor.rgb = col;`)
      .replace('#include <normal_fragment_maps>', `normal = bump(normal, -vViewPosition, gFold, uOutfit > 2.5 ? .0012 : (topSdf(vRef) > 0. && vRef.y > 1.35 ? .0048 : .0085));`)
      .replace('#include <emissivemap_fragment>', `${HEAT}
        totalEmissiveRadiance += heat(gHot, saturate(dot(normal, normalize(vViewPosition))), .6+.5*gFold)*.72;`)
  }
}
export function clothShadow(u: FigureUniforms) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${MORPH_PARS} uniform float uOutfit;`).replace('#include <begin_vertex>', `vec3 transformed = mix(position, aPosB, uMix); vRef = aRef; vGl = 0.;\n${CLOTH_VERTEX}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRef; ${GARMENTS}`).replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (max(shortsSdf(vRef), topSdf(vRef)) < 0.) discard;')
  }
  return m
}
