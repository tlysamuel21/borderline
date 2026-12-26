// Draws the ground: sea, relief, countries, their borders and the fronts between them (WebGL2). pins.js draws names and armies above it.
//
// Who holds a pixel? At peace that comes from the texture `soft`. Every connected piece of a country gets one of four classes, neighbours
// always differ, and the four channels say how much of each class lies around a point. Filtering it gives smooth borders at any zoom.
// Where land is contested or has changed hands, the shader adds up the shares of the cells around the pixel on a coarse grid instead.
// The front is where two countries are equal, so it creeps when the shares change.
(function () {
'use strict';
const VS = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D;
`;
// makes `soft`: one channel per class, blurred a little so that the steps of the raster disappear. And `wide`, half as big and much softer
const SOFT = HEAD + `uniform usampler2D home; uniform sampler2D from; uniform int pass; uniform ivec2 size; out vec4 col;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 a=vec4(0.); if(pass<2){ float G[3]=float[3](KERNEL);
  for(int i=-2;i<=2;i++){ float g=G[abs(i)];
    if(pass==0){ uvec2 h=texelFetch(home,ivec2((p.x+i+size.x)%size.x,p.y),0).rg; if(h.r>0u) a+=g*vec4(equal(ivec4(0,1,2,3),ivec4(int(h.g&3u)))); }
    else a+=g*texelFetch(from,ivec2(p.x,clamp(p.y+i,0,size.y-1)),0); } }
  else { float sum=0.; for(int i=-3;i<=3;i++){ float g=exp(-float(i*i)/3.38); sum+=g; a+=g*(pass==2?texelFetch(from,ivec2((p.x+i+size.x)%size.x,p.y),1):texelFetch(from,ivec2(p.x,clamp(p.y+i,0,size.y-1)),0)); } a/=sum; }
  col=a; }`.replace('KERNEL', '.5,.25,0.');
// how rugged the land is, a small blurred map made from the relief: it says where to add fine ridges when zoomed in
const ROUGH = HEAD + `uniform sampler2D relief; out vec4 col;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy)*16, n=textureSize(relief,0); float a=0.; for(int y=0;y<7;y++) for(int x=0;x<7;x++) a+=abs(texelFetch(relief,ivec2((p.x+x*3-1+n.x)%n.x,clamp(p.y+y*3-1,0,n.y-1)),0).r-.502); col=vec4(0.,0.,0.,sqrt(a/49.)*1.6); }`;
// a tile of fine ridges lit from the upper left (red) and a gentle wobble for borders (green, blue)
const GRAIN = HEAD + `out vec4 col;
vec2 dir(ivec2 p, int m){ p=(p%m+m)%m; uint h=uint(p.x)*374761393u+uint(p.y)*668265263u+uint(m)*97u; h=(h^(h>>13))*1274126177u; float a=float((h^(h>>16))&65535u)*9.587e-5; return vec2(cos(a),sin(a)); }
float gn(vec2 p, int m){ vec2 i=floor(p), f=p-i, u=f*f*f*(f*(f*6.-15.)+10.); ivec2 q=ivec2(i), x=ivec2(1,0), y=ivec2(0,1); return mix(mix(dot(dir(q,m),f),dot(dir(q+x,m),f-vec2(1,0)),u.x),mix(dot(dir(q+y,m),f-vec2(0,1)),dot(dir(q+x+y,m),f-vec2(1,1)),u.x),u.y); }
float hills(vec2 p){ p=p+.020*vec2(gn(p*9.,9),gn(p*9.+.5,9))+.007*vec2(gn(p*23.,23),gn(p*23.+.5,23)); float h=0., a=1., w=1., k=11.; for(int o=0;o<5;o++){ float n=1.-min(1.,abs(gn(p*k,int(k)))*2.1); n*=n*w; h+=n*a; w=clamp(n*1.7,0.,1.); a*=.52; k*=2.; } return h; }
void main(){ vec2 p=gl_FragCoord.xy/512.; float e=.0022, d=(hills(p-vec2(e,e*1.25))-hills(p+vec2(e,e*1.25)));
  col=vec4(clamp(.5+d*-1.5,0.,1.),.5+.5*(gn(p*14.,14)+.55*gn(p*31.,31)),.5+.5*(gn(p*14.+.5,14)+.55*gn(p*31.+.5,31)),1.); }`;
// rivers (red), lakes (green) and lake shores (blue) go into a mask first, so that borders can be drawn over them
const LINE = `#version 300 es
precision highp float; in vec3 a0, b0; uniform vec2 center, view; uniform float zoom, dpr, wide; out vec2 pos; flat out vec3 cap;
void main(){ vec2 a=(a0.xy-center)*zoom, b=(b0.xy-center)*zoom, d=b-a; float l=length(d), w=wide*a0.z*dpr*.5; d=l>1e-4?d/l:vec2(1.,0.);
  vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1), e=vec2(mix(-w-1.,l+w+1.,c.x),mix(-w-1.,w+1.,c.y)), p=a+d*e.x+vec2(-d.y,d.x)*e.y; pos=e; cap=vec3(l,w,0.); gl_Position=vec4(p.x*2./view.x,-p.y*2./view.y,0.,1.); }`;
const LINEF = `#version 300 es
precision highp float; in vec2 pos; flat in vec3 cap; uniform vec4 ink; out vec4 col;
void main(){ float d=length(vec2(pos.x-clamp(pos.x,0.,cap.x),pos.y))-cap.y; col=ink*clamp(.5-d,0.,1.); }`;
const LAKE = `#version 300 es
precision highp float; in vec2 at; uniform vec2 center, view; uniform float zoom; void main(){ vec2 p=(at-center)*zoom; gl_Position=vec4(p.x*2./view.x,-p.y*2./view.y,0.,1.); }`;
const LAKEF = `#version 300 es
precision mediump float; uniform vec4 ink; out vec4 col; void main(){ col=ink; }`;

const FS = HEAD + `
uniform usampler2D cells, home, state, near, wars; uniform sampler2D soft, wide, pal, relief, high, cover, water, grain, clime;
uniform vec2 size, center, view, show; uniform float zoom, dpr, phase, bump, winter, wet; uniform int me, sel;
out vec4 col;
const float WARP=.8, RWARP=1.7, RIDGE=.32, Q=6.; // the coarse grid for contested land, in map pixels
ivec2 wrap(vec2 p){ p=floor(p); return ivec2(p.x-size.x*floor(p.x/size.x),clamp(p.y,0.,size.y-1.)); } // with floats, because whole-number division is slow
// a smooth sample (cubic B-spline) from four filtered reads
vec4 spl(sampler2D t, vec2 uv, vec2 sz, float lod){
  sz/=exp2(lod); vec2 q=uv*sz-.5, i=floor(q), f=q-i, f2=f*f, f3=f2*f, a=(1.-3.*f+3.*f2-f3)/6., b=(4.-6.*f2+3.*f3)/6., d=f3/6., c=1.-a-b-d, g=a+b, h=c+d, p=(i-.5+b/g)/sz, r=(i+1.5+d/h)/sz;
  return g.y*(g.x*textureLod(t,p,lod)+h.x*textureLod(t,vec2(r.x,p.y),lod))+h.y*(g.x*textureLod(t,vec2(p.x,r.y),lod)+h.x*textureLod(t,r,lod)); }
uvec2 land(vec2 p){ return texelFetch(home,wrap(p),0).rg; }
uvec4 cell(vec2 p){ uint c=texelFetch(cells,wrap(p),0).r; if(c==0u) return uvec4(65535u); int i=int(c)-1; return texelFetch(state,ivec2(i&255,i>>8),0); }
int holder(uvec4 t){ return t.y>32767u?int(t.x>>8):int(t.x&255u); }
vec4 best(vec4 v){ float m=max(max(v.x,v.y),max(v.z,v.w)); return v.x>=m?vec4(1,0,0,0):v.y>=m?vec4(0,1,0,0):v.z>=m?vec4(0,0,1,0):vec4(0,0,0,1); }
vec4 slot(uvec4 ids, int k){ return vec4(equal(ids,uvec4(k<0?256:k))); }

vec3 tone(float v){ float x=clamp(v,0.,1.)*255.; int i=int(x); return mix(texelFetch(pal,ivec2(i,2),0).rgb,texelFetch(pal,ivec2(min(i+1,255),2),0).rgb,fract(x)); }
vec3 ocean(vec2 uv, float shore, float r){
  float v=min(1.,(zoom>4.?spl(high,uv,vec2(1536.,682.),0.):textureLod(high,uv,0.)).r*2.008);
  vec3 c=mix(vec3(.275,.545,.755),vec3(.410,.685,.860),smoothstep(.06,.50,v)); c=mix(c,vec3(.585,.815,.925),smoothstep(.48,.84,v)); c=mix(c,vec3(.715,.890,.950),smoothstep(.84,1.,v));
  c*=1.+(r-.5)*.55*bump; float off=max(-uv.y,uv.y-1.)*size.y; c=mix(c,vec3(.400,.670,.850),smoothstep(-34.,2.,off)); return mix(c,vec3(.860,.955,.965),shore*.62); }
vec3 lit(vec3 c, float r){ // sun on the slopes: shadows a little cooler, light a little warmer
  float k=(r-.5)*mix(1.36,2.05,show.y)*bump; k/=1.+.95*abs(k); return k<0.?c*(1.+k*vec3(.86,.82,.72)):mix(c,vec3(1.,.985,.94),k*.62); }

void main(){
  vec2 s=vec2(gl_FragCoord.x,view.y-gl_FragCoord.y), w=center+(s-view*.5)/zoom, uv=w/size; float z=zoom/dpr, lod=max(0.,-log2(zoom)), ok=step(0.,w.y)*step(w.y,size.y), fine=smoothstep(2.5,7.,zoom);
  // close up, a little grain makes borders and slopes look natural instead of rounded
  vec2 at=uv; float ridge=0.; if(fine>0.){ vec4 a=texture(grain,w/64.), e=texture(grain,vec2(w.y,-w.x)/152.+.37); vec2 bend=(a.gb+e.gb-1.)*fine; ridge=((a.r-.5)+(e.r-.5)*.8)*fine; at=uv+bend*RWARP/size; w+=bend*WARP; uv=w/size; }
  // the wide sample gives the bands along borders and coasts, and tells most pixels that they are far from both
  vec4 one=vec4(1.), cb=(zoom>7.?spl(wide,uv,size*.5,0.):textureLod(wide,uv,0.))*ok, c=cb; float Lb=dot(cb,one), top=max(max(cb.r,cb.g),max(cb.b,cb.a)); if(top<.992&&Lb>.006) c=spl(soft,uv,size,lod)*ok;
  vec4 cx=dFdx(c), cy=-dFdy(c); float L=dot(c,one); vec2 gL=vec2(dot(cx,one),dot(cy,one)); float low=.15/max(zoom,1.), dc=L>.99?1e4:(L-.47)/max(length(gL),max(1e-5,low*(1.-smoothstep(.1,.4,L-.47)))); // distance to the coast in screen pixels, land above 0. In a strait that nearly closes the slope vanishes, hence the floor
  float r=zoom>1.9?spl(relief,at,size,0.).r:textureLod(relief,uv,lod).r;
  vec3 sea=vec3(0.); if(dc<1.){ sea=ocean(uv,smoothstep(.5-.5*tanh(min(6.,16./z)*.325),.52,Lb),r); if(dc<-1.||L<.02){ col=vec4(sea,1.); return; } }

  // the two strongest classes here, and which countries they are. Far from any border that is one read
  int k=-1, h1=-1, o=-1, h2=-1; bool small1=false, small2=false; float F1=1., F2=0., d=1e4, db=d; vec2 g1=vec2(0.), g2=g1, p1=w, p2=w; vec4 m1=vec4(equal(cb,vec4(top)));
  if(top>=.992){ uvec2 h=land(w); k=int(h.r)-1; small1=(h.g&4u)>0u; if(k<0){ col=vec4(ocean(uv,1.,r),1.); return; } }
  else {
    m1=best(c); vec4 m2=best(c*(1.-m1)-m1); uint i1=uint(dot(m1,vec4(0,1,2,3))), i2=uint(dot(m2,vec4(0,1,2,3)));
    g1=vec2(dot(cx,m1),dot(cy,m1))/L; g2=vec2(dot(cx,m2),dot(cy,m2))/L; F1=dot(c,m1)/L; F2=dot(c,m2)/L; float gl=max(length(g1-g2),1e-5), px=max(1.,1./zoom); if(F2>.004) d=(F1-F2)/max(gl,2.*low*(1.-smoothstep(.2,.8,F1-F2)));
    vec2 dir=(g1-g2)/gl; uvec2 h=land(w); bool got=h.r>0u&&(h.g&3u)==i1;
    if(!got){ vec2 to=L<.98?gL/max(length(gL),1e-5):dir; for(int i=0;i<3&&!got;i++){ p1=w+to*px*(.5+.6*float(i)); h=land(p1); got=h.r>0u&&(h.g&3u)==i1; }
      for(int i=0;i<8&&!got;i++){ float a=float(i)*.7854; p1=w+vec2(cos(a),sin(a))*px*1.3; h=land(p1); got=h.r>0u&&(h.g&3u)==i1; } if(!got){ p1=w; h=land(p1); } if(h.r==0u){ col=vec4(ocean(uv,1.,r),1.); return; } }
    k=int(h.r)-1; small1=(h.g&4u)>0u;
    if(d/zoom<4.){ bool hit=false; for(int i=0;i<4&&!hit;i++){ p2=w-dir*(d/zoom+px*(.45+.6*float(i))); uvec2 q=land(p2); hit=q.r>0u&&(q.g&3u)==i2; if(hit){ h2=int(q.r)-1; small2=(q.g&4u)>0u; } }
      for(int i=0;i<8&&!hit&&d<9.*dpr;i++){ float a=float(i)*.7854+.3927; p2=w+vec2(cos(a),sin(a))*(d/zoom+px*1.2); uvec2 q=land(p2); hit=q.r>0u&&(q.g&3u)==i2; if(hit){ h2=int(q.r)-1; small2=(q.g&4u)>0u; } } } // where three countries meet the slope can point past the second
    db=d; if(h2<0) d=1e4; }
  h1=k; o=h2;

  // contested or changed land. The coarse grid knows which countries (up to four) hold or claim land around here. The cells around the pixel say how
  // much each of them holds now (S) and held at the start (Z), both with their slopes, and how much changed (E). C is what the two countries of
  // the old borders lost: one that holds nothing here any more needs no place among the four
  int so=-1; float stripe=0., hatch=0.; vec2 value=vec2(0.), q=w/Q, b0=floor(q), f=q-b0-.5, n=size/Q; uvec4 ids=texelFetch(near,ivec2(b0.x-n.x*floor(b0.x/n.x),clamp(b0.y,0.,ceil(n.y)-1.)),0); bool live=ids.r<255u;
  if(live||show.x>0.){
    vec3 wx=vec3(.5*(.5-f.x)*(.5-f.x),.75-f.x*f.x,.5*(.5+f.x)*(.5+f.x)), wy=vec3(.5*(.5-f.y)*(.5-f.y),.75-f.y*f.y,.5*(.5+f.y)*(.5+f.y)), ex=vec3(f.x-.5,-2.*f.x,f.x+.5)/Q, ey=vec3(f.y-.5,-2.*f.y,f.y+.5)/Q;
    vec4 S=vec4(0.), Sx=S, Sy=S, Z=S, Zx=S, Zy=S, E1=S, E2=S, sum=S, St=S, Ha=S, by=S; vec2 C=vec2(0.);
    for(int y=0;y<3;y++) for(int x=0;x<3;x++){ uvec4 t=cell((b0+vec2(x-1,y-1)+.5)*Q); if(t.x==65535u||(t.z>>15)>0u) continue; vec3 g=vec3(wx[x]*wy[y],ex[x]*wy[y],wx[x]*ey[y]);
      if(live){ float u=float(t.y)/65535., con=min(u,1.-u), old=float((t.z>>8)&127u)/127.; vec4 A=vec4(equal(ids,uvec4(t.x&255u))), B=vec4(equal(ids,uvec4(t.x>>8))), H=vec4(equal(ids,uvec4(t.z&255u))), now=mix(A,B,u), ch=abs(now-H), k1=g.x*smoothstep(0.,.2,now);
        S+=now*g.x; Sx+=now*g.y; Sy+=now*g.z; Z+=H*g.x; Zx+=H*g.y; Zy+=H*g.z; E1+=ch*g.x; E2+=ch*ch*g.x; int h=int(t.z&255u); if(int(t.x)!=(h|65280)) C+=vec2(h==h1,h==h2)*g.x; sum+=k1; St+=k1*con; Ha+=k1*old; by+=(A+B)*(g.x*(con+old*.1)); }
      if(show.x>0.&&t.w<65535u) value+=vec2(float(t.w)/65534.,1.)*g.x*(holder(t)==k?1.:.02); }
    if(show.x>0.&&value.y<.05){ uvec4 t=cell(p1); if(t.w<65535u) value+=vec2(float(t.w)/65534.,1.)*.2; } // countries too small for the grid
    if(live){
      uvec4 t1=cell(p1); int c1=holder(t1), c2=h2<0?-1:holder(cell(p2)); E2/=E1+1e-4;
      vec4 I=smoothstep(0.,.10,E2), e=1.-smoothstep(.02,.30,E2), v1=slot(ids,small1?-1:h1), v2=slot(ids,small2?-1:h2), n1=slot(ids,c1), n2=slot(ids,c2), rest=1.-I+I*e;
      C=smoothstep(0.,.02,C)*vec2(!small1,!small2)*(1.-vec2(dot(v1,one),dot(v2,one))); float a1=1.-dot(v1,I)-C.x, a2=1.-dot(v2,I)-C.y, v=(1.-F1*a1-F2*a2)/max(dot(S-(1.-I)*Z,one),1e-3); v1=v1*I*e+n1*a1; v2=v2*I*e+n2*a2;
      vec4 P=v*(S-Z*rest)+v1*F1+v2*F2, Px=(v/zoom)*(Sx-Zx*rest)+v1*g1.x+v2*g2.x, Py=(v/zoom)*(Sy-Zy*rest)+v1*g1.y+v2*g2.y;
      vec3 x1=vec3(F1,g1)*a1*(1.-dot(n1,one)), x2=c2<0?vec3(0.):vec3(F2,g2)*a2*(1.-dot(n2,one)); if(c2==c1){ x1+=x2; x2=vec3(0.); } // neighbours that are not involved
      vec4 o1=best(P), o2=best(P-o1*9.); vec3 w1=vec3(dot(P,o1),dot(Px,o1),dot(Py,o1)), w2=vec3(dot(P,o2),dot(Px,o2),dot(Py,o2)); k=int(dot(vec4(ids),o1)+.5); o=int(dot(vec4(ids),o2)+.5);
      if(x1.x>w1.x){ w2=w1; o=k; w1=x1; k=c1; } else if(x1.x>w2.x){ w2=x1; o=c1; } if(x2.x>w1.x){ w2=w1; o=k; w1=x2; k=c2; } else if(x2.x>w2.x){ w2=x2; o=c2; } if(w1.x<=0.) k=c1;
      db=d=w2.x>.004?(w1.x-w2.x)/max(length(w1.yz-w2.yz),1e-5):1e4;
      // stripes: how contested the land of the holder is, and by whom
      if(small1){ int A=int(t1.x&255u), B=int(t1.x>>8); float u=float(t1.y)/65535.; so=A==k?B:A; if(so==255) so=-1; else { stripe=min(u,1.-u); hatch=float((t1.z>>8)&127u)/127.; } }
      else { vec4 mk=slot(ids,k), ot=best(by*(1.-mk)-mk); float h=dot(sum,mk); if(h>0.&&dot(by,ot)>0.){ so=int(dot(vec4(ids),ot)+.5); stripe=dot(St,mk)/h; hatch=dot(Ha,mk)/h; } }
    } }

  // colors
  vec3 b=texelFetch(pal,ivec2(k,0),0).rgb;
  if(show.x>0.&&value.y>0.) b=mix(b,tone(value.x/value.y),show.x*min(1.,value.y*50.));
  if(show.y>0.){ vec3 a=(zoom>1.4?spl(cover,at,vec2(1536.,682.),0.):textureLod(cover,uv,max(0.,lod-1.))).rgb; a=pow(a,vec3(1.45)); a=mix(vec3(dot(a,vec3(.3,.55,.15))),a,1.25); b=mix(b,a,show.y); }
  if(so>=0){ vec3 a=texelFetch(pal,ivec2(so,max(show.x,show.y)>.5?1:0),0).rgb; vec2 e=s-view*.5; float tri=abs(fract(dot(e,vec2(.454,.891))/(dpr*8.)+phase)-.5)*2., aa=1.6/(8.*dpr);
    // broad at the front, thinner and fainter over a long way behind it. Two similar colors are pushed apart, or the stripes would drown
    float wd=max(.5*pow(min(1.,stripe*2.1),.62),hatch*.27), df=dot(a-b,vec3(.3,.59,.11)); a=clamp(a*(1.+(df<0.?-1.:1.)*max(0.,.36-length(a-b))*.8),0.,1.);
    b=mix(b,a,(1.-smoothstep(wd-aa*.5,wd+aa*.5,tri))*max(smoothstep(.0,.13,stripe),hatch*.92)); }
  vec4 air=texture(clime,uv); if(fine>0.){ r+=ridge*smoothstep(.12,.75,air.a)*RIDGE; }
  vec3 ground=lit(b,r);
  // snow: the usual temperature of the season, colder on the heights, warmer in the valleys
  float warm=(air.r*255.-128.+(air.g*255.-128.)*winter)/3.; if(warm<18.){ float peak=max(0.,textureLod(high,at,0.).r*2.-1.); warm-=clamp(peak*peak-air.b*air.b,-.35,.6)*36.; float snow=(1.-smoothstep(-9.,1.,warm+(r-.5)*7.))*bump; ground=mix(ground,vec3(.955,.972,.985)*(.78+.44*r),snow*mix(.29+.20*smoothstep(.12,.45,peak),.62,show.y)*(1.-.75*show.x)); }
  float lake=0.; if(wet>0.){ vec4 a=texelFetch(water,ivec2(gl_FragCoord.xy),0); float t=1.-.45*max(show.x,0.); ground=mix(ground,vec3(.300,.560,.780),a.r*.88*t); ground=mix(ground,vec3(.610,.820,.915),a.g); ground=mix(ground,vec3(.200,.360,.480),a.b*.55); lake=a.g; }

  // borders: a soft band of the country's own deeper color, then a thin dark line
  vec2 e=tanh(vec2(.49,1.95)/max(z,1.)); float dd=d/dpr, own=dot(cb,m1), band=mix(1.-smoothstep(e.x,e.y,(own-.5)*2.),1.-smoothstep(1.5,6.,min(db,dc)/dpr),live?1.:smoothstep(2.6,3.4,z)); band=max(0.,band);
  vec3 deep=b*b*(1.05-.25*b); ground=mix(ground,lit(deep,r),band*(.62-.5*lake));
  bool war=o>=0&&k!=o&&texelFetch(wars,ivec2(k,o),0).r>0u, mine=k==me||o==me;
  if(war) ground=mix(ground,vec3(1.,.985,.93),(1.-smoothstep(.5,5.,dd))*.62);
  if(k==sel&&sel!=me) ground=mix(ground,vec3(1.),.13+.5*(1.-smoothstep(1.,4.5,dd)));
  float lw=(mine||war?1.55:1.05)*mix(.62,1.,smoothstep(.3,1.3,z))*dpr*.5, line=1.-smoothstep(lw-.5,lw+.5,d);
  if(o>=0&&o!=k) ground=mix(ground,vec3(.085,.105,.135),line*(mine||war?.9:.74)*mix(.6,1.,smoothstep(.25,1.,z)));
  float cl=1.-smoothstep(.4*dpr,1.1*dpr,dc); ground=mix(ground,deep*.42,cl*.7);
  col=vec4(dc<1.?mix(sea,ground,clamp(dc+.5,0.,1.)):ground,1.);
}`;

// The same map from a handful of reads, for phones that cannot draw the shader above or only far too slowly. The four cells around a pixel
// vote with their shares, so borders are straight lines instead of steps and the front still creeps
const PLAIN = HEAD + `
uniform usampler2D cells, state, wars; uniform sampler2D pal, relief, high, cover; uniform vec2 size, center, view, show; uniform float zoom, dpr, phase, bump; uniform int me, sel; out vec4 col;
uvec4 cell(vec2 p){ p=floor(p); uint c=texelFetch(cells,ivec2(p.x-size.x*floor(p.x/size.x),clamp(p.y,0.,size.y-1.)),0).r; if(c==0u) return uvec4(65535u); int i=int(c)-1; return texelFetch(state,ivec2(i&255,i>>8),0); }
float part(int k, vec4 g, ivec4 A, ivec4 B, vec4 u){ return dot(g,vec4(equal(A,ivec4(k)))*(1.-u)+vec4(equal(B,ivec4(k)))*u); }
float top(vec4 v){ return max(max(v.x,v.y),max(v.z,v.w)); }
int at(vec4 v, float m, ivec4 l){ return v.x>=m?l.x:v.y>=m?l.y:v.z>=m?l.z:l.w; }
void main(){
  vec2 s=vec2(gl_FragCoord.x,view.y-gl_FragCoord.y), w=center+(s-view*.5)/zoom, uv=w/size; float z=zoom/dpr, f=max(1.,.75*dpr/zoom), r=texture(relief,uv).r; vec2 q=w/f-.5, i=floor(q), e=q-i;
  uvec4 a=cell((i+.5)*f), b=cell((i+vec2(1.5,.5))*f), c=cell((i+vec2(.5,1.5))*f), d=cell((i+1.5)*f); vec4 g=vec4((1.-e.x)*(1.-e.y),e.x*(1.-e.y),(1.-e.x)*e.y,e.x*e.y), u=vec4(a.y,b.y,c.y,d.y)/65535.;
  ivec4 x=ivec4(a.x,b.x,c.x,d.x), A=x&255, B=x>>8, H=ivec4(u.x>.5?B.x:A.x,u.y>.5?B.y:A.y,u.z>.5?B.z:A.z,u.w>.5?B.w:A.w); vec4 n=vec4(part(H.x,g,A,B,u),part(H.y,g,A,B,u),part(H.z,g,A,B,u),part(H.w,g,A,B,u));
  float m=top(n); int k=at(n,m,H); n*=vec4(notEqual(H,ivec4(k))); float m2=top(n), px=m2>0.?(m-m2)*.5*f*zoom:1e4, dd=px/dpr; int o=m2>0.?at(n,m2,H):-1; bool out_=w.y<0.||w.y>=size.y; vec3 y;
  if(k==255||out_){ float v=min(1.,texture(high,uv).r*2.008), off=max(-uv.y,uv.y-1.)*size.y; y=mix(vec3(.275,.545,.755),vec3(.410,.685,.860),smoothstep(.06,.50,v)); y=mix(y,vec3(.585,.815,.925),smoothstep(.48,.84,v)); y=mix(y,vec3(.715,.890,.950),smoothstep(.84,1.,v));
    y*=1.+(r-.5)*.55*bump; y=mix(y,vec3(.400,.670,.850),smoothstep(-34.,2.,off)); if(o>=0&&!out_) y=mix(y,vec3(.860,.955,.965),(1.-smoothstep(.5,4.,dd))*.6); col=vec4(y,1.); return; }
  y=texelFetch(pal,ivec2(k,0),0).rgb; vec4 same=g*vec4(equal(H,ivec4(k)));
  if(show.x>0.){ vec4 v=vec4(a.w,b.w,c.w,d.w), h=same*vec4(lessThan(v,vec4(65534.5))); float t=dot(h,vec4(1.)); if(t>0.) y=mix(y,texelFetch(pal,ivec2(int(clamp(dot(v,h)/t/65534.,0.,1.)*255.),2),0).rgb,show.x); }
  if(show.y>0.) y=mix(y,pow(texture(cover,uv).rgb,vec3(1.45)),show.y);
  vec4 con=min(u,1.-u), old=vec4((ivec4(a.z,b.z,c.z,d.z)>>8)&127)/127., l=same*(con+old*.1); float lm=top(l), st=dot(con,g), ha=dot(old,g);
  if(lm>0.){ int so=at(l,lm,ivec4(A.x==k?B.x:A.x,A.y==k?B.y:A.y,A.z==k?B.z:A.z,A.w==k?B.w:A.w)); if(so!=255){ vec3 p=texelFetch(pal,ivec2(so,max(show.x,show.y)>.5?1:0),0).rgb; float tri=abs(fract(dot(s-view*.5,vec2(.454,.891))/(dpr*8.)+phase)-.5)*2., wd=max(.5*pow(min(1.,st*2.1),.62),ha*.27), aa=1.6/(8.*dpr), df=dot(p-y,vec3(.3,.59,.11)); p=clamp(p*(1.+(df<0.?-1.:1.)*max(0.,.36-length(p-y))*.8),0.,1.); // as in the full shader
    y=mix(y,p,(1.-smoothstep(wd-aa*.5,wd+aa*.5,tri))*max(smoothstep(.0,.13,st),ha*.92)); } }
  float sun=(r-.5)*1.36*bump; sun/=1.+.95*abs(sun); y=sun<0.?y*(1.+sun*vec3(.86,.82,.72)):mix(y,vec3(1.,.985,.94),sun*.62);
  bool war=o>=0&&o<255&&texelFetch(wars,ivec2(k,o),0).r>0u, mine=k==me||o==me; if(war) y=mix(y,vec3(1.,.985,.93),(1.-smoothstep(.5,4.,dd))*.6); if(k==sel&&sel!=me) y=mix(y,vec3(1.),.16);
  float lw=(mine||war?1.55:1.05)*mix(.62,1.,smoothstep(.3,1.3,z))*dpr*.5; if(o>=0) y=mix(y,vec3(.085,.105,.135),(1.-smoothstep(lw-.5,lw+.5,px))*(o==255?.4:mine||war?.9:.74)*mix(.6,1.,smoothstep(.25,1.,z)));
  col=vec4(y,1.);
}`;

const STEPS = [1, .82, .66, .52, .4], PACE = 'borderline-pace', TRY = 'borderline-draw'; // how fine the ground is drawn when a phone is too slow for the full size, and what it remembers about that
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const IVORY = [247, 240, 220];
const TONES = ['#7c9bd4', '#e2c07f', '#a58cab', '#96b57c', '#cf9f6a', '#6fb0a4', '#b9a5dc', '#b3b05c', '#cfa0bd', '#8a9fb4', '#c5d181', '#6c9c78', '#efc9a2', '#8f8ac6', '#b59a7a', '#a9c9b4'].map(hex);
const FIRST = { RUS: 3, CHN: 1, CAN: 2, USA: 10, BRA: 5, AUS: 4, IND: 6, KAZ: 0, ARG: 8, DNK: 15, SAU: 12 }, FIRST39 = { SUN: 4, DEU: 9, GBR: 8, FRA: 0, ITA: 3, JPN: 2, CHN: 1, USA: 10, IND: 6, CAN: 13, AUS: 14, BRA: 5, ARG: 12, TUR: 7, IRN: 11, SAU: 12 }; // big countries choose their color first
const lab = c => { const [r, g, b] = c.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), l = Math.cbrt(.4122 * r + .5363 * g + .0514 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .6300 * b); return [.2105 * l + .7936 * m - .0041 * s, 1.9780 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s]; };
const gap = (a, b) => Math.hypot((a[0] - b[0]) * .8, a[1] - b[1], a[2] - b[2]);
const START = [0, .28, .5, .85, 1.4, 2.2, 3.2]; // the zoom at which rivers of each rank appear
function round(p, close) { // cuts the sharp corners of a line, twice, so that it flows
  for (let t = 0; t < 2; t++) { const n = p.length / 2, q = close ? [] : [p[0], p[1]]; for (let i = close ? 0 : 1; i < (close ? n : n - 1); i++) { const a = (i + n - 1) % n, b = (i + 1) % n, x = p[2 * i], y = p[2 * i + 1], ux = p[2 * a] - x, uy = p[2 * a + 1] - y, vx = p[2 * b] - x, vy = p[2 * b + 1] - y, l = Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy)); if (!l) continue; if (ux * vx + uy * vy < -.97 * l) q.push(x, y); else q.push(x + ux * .25, y + uy * .25, x + vx * .25, y + vy * .25); } if (!close) q.push(p[2 * n - 2], p[2 * n - 1]); p = q; }
  return p; }
const NINE = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const UNIT = ['cells', 'home', 'state', 'near', 'wars', 'soft', 'pal', 'relief', 'high', 'cover', 'water', 'grain', 'clime', 'wide']; // 14 of the 16 a phone must have; 15 is for building

class MapView {
  constructor(gl, lab, top, map, flags) {
    this.el = gl; this.lab = lab; this.top = top; this.map = map; this.flags = flags; this.x = map.W * .53; this.y = map.H * .36; this.z = .4; this.sel = -1; this.selCity = -1; this.inset = { t: 0, b: 0, l: 0, r: 0 }; this.fx = []; this.pins = []; this.shown = [];
    this.def = null; this.frac = 1; this.phase = 0; this.show = [0, 0]; this.bump = 0; this.img = {}; this.ver = 0;
    this.plain = this.risky(); this.step = 0; this.auto = !navigator.webdriver; if (this.auto) try { this.step = clamp(localStorage.getItem(PACE) - 1, 0, STEPS.length - 1); } catch {}
    this.bad = this.fine = this.asked = this.calm = 0; this.wait = 2e4; this.retry = 12e4; // plain: the simple shader. step, auto and so on: see pace(). Tests draw at full size unless they set auto
    const g = this.gl = gl.getContext('webgl2', { antialias: false, alpha: false }); if (!g) throw new Error('webgl2');
    this.beat = 16; this.work = 5; this.was = 0; this.watch(); this.init(); this.size(); this.need = this.needLab = true;
  }

  // ---------- setting up ----------
  risky() { // true for some hours if the page died twice in a row while it drew its first pictures: then the simple map comes first. Closing or leaving the page in that time is no death
    const put = (n, t) => { try { if (n) localStorage.setItem(TRY, n + ' ' + t); else localStorage.removeItem(TRY); } catch {} }; let n = 0, t = Date.now(); try { const l = (localStorage.getItem(TRY) || '').split(' ').map(Number); if (t - l[1] < 2e7) { n = l[0]; if (n > 1) t = l[1]; } } catch {}
    put(n + 1, t); const away = () => { if (document.hidden) fine(); }, fine = () => { removeEventListener('pagehide', fine); document.removeEventListener('visibilitychange', away); clearInterval(w); put(n > 1 ? n : 0, t); }, w = setInterval(() => { if (this.ready && ++k > 2 || Date.now() - t0 > 15000) fine(); }, 1000), t0 = Date.now(); let k = 0; addEventListener('pagehide', fine); document.addEventListener('visibilitychange', away); return this.weak = n > 1; }
  watch() { const e = this.el; e.addEventListener('webglcontextlost', v => { v.preventDefault(); this.lost = true; this.since = performance.now(); }); e.addEventListener('webglcontextrestored', () => { if (e === this.el) { this.lost = false; this.again(); } }); }
  revive(now) { // the phone took the drawing away and does not give it back: start over on a new canvas
    if (document.hidden) this.since = now; if (now - this.since < 2500) return; this.since = now; const c = this.el.cloneNode(), g = c.getContext('webgl2', { antialias: false, alpha: false }); if (!g || g.isContextLost()) return; this.el.replaceWith(c); this.el = c; this.gl = g; this.lost = false; this.watch(); this.again(); }
  again() { // everything the graphics chip knew is gone, for instance after a while in the background
    this.easing(3000); this.fence = null; this.init(); this.homes = null; for (const k in this.img) this.photo(k, this.img[k]); if (this.map.geo) this.channels(this.map.geo); if (this.game) { this.wsig = null; this.sync(this.game); } this.need = this.needLab = true; }
  easy(why) { // from now on the simple ground. False if that is what failed
    if (this.plain) return false; console.warn('Simple map: ' + why); this.plain = true; this.eased = performance.now(); if (this.lost) return true; const g = this.gl; for (const k of ['soft', 'wide', 'home', 'water', 'grain']) if (this.t[k]) { g.deleteTexture(this.t[k]); this.t[k] = null; } this.floor(); this.ver++; return this.need = true; }
  full() { // the simple ground ran well for a while: another try with the beautiful one. It costs one slow picture, and easy() is still there
    const g = this.gl; for (const k in this.t) if (this.t[k]) g.deleteTexture(this.t[k]); if (this.lines) g.deleteBuffer(this.lines); this.plain = false; this.again(); this.easing(4000); if (this.plain) this.weak = true; }
  easing(ms) { this.calm = performance.now() + ms; this.bad = 0; } // loading, coming back from the background or a throttled page say nothing about how fast the phone draws
  floor() { // the program that draws the ground, and the unit each of its pictures is on
    const g = this.gl; this.ground = this.prog(VS, this.plain ? PLAIN : MapView.FS || FS); g.useProgram(this.ground.p); UNIT.forEach((k, i) => { if (this.ground.u[k]) g.uniform1i(this.ground.u[k], i); }); }
  prog(vs, fs, attr = []) {
    const g = this.gl, p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]]) { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(o)); g.attachShader(p, o); }
    attr.forEach((a, i) => g.bindAttribLocation(p, i, a)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) throw new Error(g.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS) || 0; i < n; i++) { const { name } = g.getActiveUniform(p, i); u[name] = g.getUniformLocation(p, name); } return { p, u }; }
  tex(k, w, h, int, fmt, type, data, soft, mips) { // make or fill a texture on its own fixed unit
    const g = this.gl, n = UNIT.indexOf(k); g.activeTexture(g.TEXTURE0 + n); if (!this.t[k]) { this.t[k] = g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.t[k]);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mips ? g.LINEAR_MIPMAP_LINEAR : soft ? g.LINEAR : g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, soft ? g.LINEAR : g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, mips || k === 'high' ? g.REPEAT : g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); }
    if (data && !ArrayBuffer.isView(data)) g.texImage2D(g.TEXTURE_2D, 0, int, fmt, type, data); else g.texImage2D(g.TEXTURE_2D, 0, int, w, h, 0, fmt, type, data); }
  init() {
    const g = this.gl, { W, H, N, cell } = this.map; this.t = {}; g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); g.disable(g.DITHER);
    let gr = null; if (!this.plain) try { this.floor(); this.blur = this.prog(VS, SOFT); this.rug = this.prog(VS, ROUGH); gr = this.prog(VS, GRAIN); this.riv = this.prog(LINE, LINEF, ['a0', 'b0']); this.lake = this.prog(LAKE, LAKEF, ['at']); } catch (e) { console.warn('Simple map: ' + e.message); this.plain = this.weak = true; } if (this.plain) this.floor(); this.vao = g.createVertexArray(); this.lines = null; this.fbo = g.createFramebuffer();
    this.sh = Math.ceil(N / 256); this.gw = W / 6; this.gh = Math.ceil(H / 6);
    this.tex('cells', W, H, g.R16UI, g.RED_INTEGER, g.UNSIGNED_SHORT, cell);
    this.tex('near', this.gw, this.gh, g.RGBA8UI, g.RGBA_INTEGER, g.UNSIGNED_BYTE, this.ids ??= new Uint8Array(this.gw * this.gh * 4).fill(255));
    this.tex('state', 256, this.sh, g.RGBA16UI, g.RGBA_INTEGER, g.UNSIGNED_SHORT, this.st ??= new Uint16Array(256 * this.sh * 4));
    this.tex('wars', 256, 256, g.R8UI, g.RED_INTEGER, g.UNSIGNED_BYTE, this.wars ??= new Uint8Array(65536));
    this.tex('pal', 256, 3, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, this.pal ??= new Uint8Array(3072));
    this.tex('relief', 1, 1, g.R8, g.RED, g.UNSIGNED_BYTE, new Uint8Array([128]), true, true); g.generateMipmap(g.TEXTURE_2D);
    this.tex('high', 1, 1, g.R8, g.RED, g.UNSIGNED_BYTE, new Uint8Array([60]), true);
    this.tex('cover', 1, 1, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([150, 160, 110, 255]), true, true); g.generateMipmap(g.TEXTURE_2D);
    if (!this.plain) { this.tex('grain', 512, 512, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, null, true, true); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.REPEAT); this.pass(gr, 512, 512, this.t.grain, () => {}); g.activeTexture(g.TEXTURE0 + UNIT.indexOf('grain')); g.generateMipmap(g.TEXTURE_2D); g.deleteProgram(gr.p); }
    this.tex('water', 1, 1, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); this.ww = 0; this.sig = ''; this.weather();
  }
  split(map) { // connected pieces of countries, in four classes so that neighbours differ
    const { N, off, nb, home } = map, id = new Int32Array(N).fill(-1), q = new Int32Array(N), size = []; for (let s = 0; s < N; s++) { if (id[s] >= 0) continue; const m = size.length; let n = 1; q[0] = s; id[s] = m; for (let h = 0; h < n; h++) for (let j = off[q[h]]; j < off[q[h] + 1]; j++) { const w = nb[j]; if (id[w] < 0 && home[w] === home[s]) { id[w] = m; q[n++] = w; } } size.push(n); }
    const M = size.length, adj = Array.from({ length: M }, () => new Set()), c = new Uint8Array(M), cost = new Int32Array(M * 4), hot = new Int32Array(M * 4); for (let i = 0; i < N; i++) for (let j = off[i]; j < off[i + 1]; j++) if (id[nb[j]] !== id[i]) adj[id[i]].add(id[nb[j]]);
    for (let m = 0; m < M; m++) { const u = [0, 0, 0, 0]; for (const n of adj[m]) if (n < m) u[c[n]]++; c[m] = u.indexOf(Math.min(...u)); } for (let m = 0; m < M; m++) for (const n of adj[m]) cost[m * 4 + c[n]]++;
    for (let t = 1; t < 20000; t++) { let bm = -1, bc = 0, bd = 1e9; for (let m = 0; m < M; m++) { const a = cost[m * 4 + c[m]]; if (a) for (let k = 0; k < 4; k++) if (k !== c[m] && hot[m * 4 + k] < t) { const d = cost[m * 4 + k] - a; if (d < bd) { bd = d; bm = m; bc = k; } } } if (bm < 0) break; hot[bm * 4 + c[bm]] = t + 6 + t % 7; for (const n of adj[bm]) { cost[n * 4 + c[bm]]--; cost[n * 4 + bc]++; } c[bm] = bc; }
    return { id, size, c }; }
  raster(map) { // the borders of this world: once per map
    const g = this.gl, { W, H, N, cell, home } = map, { id, size, c } = this.split(map), lut = new Uint16Array(N + 1), out = new Uint16Array(W * H); this.small = new Uint8Array(N); this.homes = home;
    for (let i = 0; i < N; i++) { this.small[i] = size[id[i]] < 2 ? 1 : 0; lut[i + 1] = home[i] + 1 | (c[id[i]] | this.small[i] << 2) << 8; } for (let o = 0; o < out.length; o++) { const v = cell[o]; if (v) out[o] = lut[v]; }
    if (this.plain) { this.ver++; return; }
    this.tex('home', W, H, g.RG8UI, g.RG_INTEGER, g.UNSIGNED_BYTE, new Uint8Array(out.buffer));
    if (!this.t.soft) { this.tex('soft', W, H, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, null, true, true); this.tex('wide', W >> 1, H >> 1, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, null, true); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT); }
    const spare = (w, h) => { const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + 15); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, w, h); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST); return t; }, go = (n, from, to, w, h) => this.pass(this.blur, w, h, to, u => { g.uniform1i(u.home, UNIT.indexOf('home')); g.uniform1i(u.from, from); g.uniform2i(u.size, w, h); g.uniform1i(u.pass, n); }), S = UNIT.indexOf('soft');
    let t = spare(W, H); go(0, UNIT.indexOf('pal'), t, W, H); go(1, 15, this.t.soft, W, H); g.deleteTexture(t); g.activeTexture(g.TEXTURE0 + S); g.generateMipmap(g.TEXTURE_2D);
    t = spare(W >> 1, H >> 1); go(2, S, t, W >> 1, H >> 1); go(3, 15, this.t.wide, W >> 1, H >> 1); g.deleteTexture(t); this.ver++; }

  // ---------- pictures of the land: they arrive after the first frame ----------
  photo(k, im) { this.easing(2500); const g = this.gl, big = k !== 'high'; this.img[k] = im; if (this.lost) return; if (this.t[k]) { g.deleteTexture(this.t[k]); this.t[k] = null; } this.tex(k, 0, 0, k === 'cover' ? g.RGBA8 : g.R8, k === 'cover' ? g.RGBA : g.RED, g.UNSIGNED_BYTE, im, true, big); if (big) g.generateMipmap(g.TEXTURE_2D); if (k === 'relief') this.rugged(); this.ver++; this.need = true; }
  pass(prog, w, h, to, set) { const g = this.gl; g.useProgram(prog.p); g.viewport(0, 0, w, h); g.disable(g.BLEND); g.bindVertexArray(this.vao); g.bindFramebuffer(g.FRAMEBUFFER, this.fbo); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, to, 0); set(prog.u); g.drawArrays(g.TRIANGLES, 0, 3); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, null, 0); g.bindFramebuffer(g.FRAMEBUFFER, null); }
  rugged() { const g = this.gl, { W, H } = this.map; if (!this.img.relief || this.plain) return; g.colorMask(false, false, false, true); this.pass(this.rug, W >> 4, Math.ceil(H / 16), this.t.clime, u => g.uniform1i(u.relief, UNIT.indexOf('relief'))); g.colorMask(true, true, true, true); }
  async load() {
    this.loading = true; const get = async (k, f) => { const early = this.given && this.given[f], im = early || new Image(); if (!early) { im.crossOrigin = 'anonymous'; im.src = f; } if (!im.complete) await new Promise((ok, no) => { im.onload = ok; im.onerror = no; }); if (!im.naturalWidth) throw new Error(f); await im.decode?.().catch(() => {}); this.photo(k, im); };
    const all = await Promise.allSettled([get('relief', 'relief.webp'), get('high', 'height.webp'), get('cover', 'cover.webp'), (async () => { await new Promise(s => setTimeout(s, 30)); if (this.map.geo && !this.lost && !this.lines) this.channels(this.map.geo); })()]);
    this.ready = true; this.easing(2500); if (all[0].status === 'rejected') this.standIn(); this.need = true; }
  lands() { if (this.lost || !this.map.geo) return; this.weather(); this.channels(this.map.geo); } // the land data came after the first picture: climate, rivers, lakes
  standIn() { // hills made of noise, for when the pictures do not arrive
    const { W, H, cell, terr } = this.map, w = 768, h = 341, f = W / w, a = new Uint8Array(w * h), land = this.map.land || terr, r = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
    const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (r(i, j) * (1 - u) + r(i + 1, j) * u) * (1 - v) + (r(i, j + 1) * (1 - u) + r(i + 1, j + 1) * u) * v; }, up = (x, y) => 1 - Math.abs(2 * n(x * .09, y * .09) - 1) + .5 * (1 - Math.abs(2 * n(x * .21, y * .21 + 7) - 1));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = cell[Math.min(H - 1, y * f | 0) * W + (x * f | 0)]; a[y * w + x] = 128 + (c ? clamp((up(x + 1, y + 1) - up(x, y)) * (land[c - 1] === 1 ? 420 : 90), -90, 90) : 0); }
    const g = this.gl; this.tex('relief', w, h, g.R8, g.RED, g.UNSIGNED_BYTE, a, true, true); g.generateMipmap(g.TEXTURE_2D); this.ver++; }

  weather() { // a small map of the climate: mean temperature, how much it swings over the year, height
    const { W, H, N, X, Y, lat, geo, elev } = this.map, w = W / 16, h = Math.ceil(H / 16), a = new Float32Array(w * h * 4), out = new Uint8Array(w * h * 4); for (let i = 0; i < N; i++) { const j = ((Y[i] >> 4) * w + (X[i] >> 4)) * 4, l = lat[i], e = elev ? elev[i] : 0; a[j] += geo ? geo.mid[i] : 128 + 3 * (28 - l * l * .0125); a[j + 1] += geo ? geo.amp[i] : 128 + l; a[j + 2] += Math.sqrt(e / 6000) * 255; a[j + 3]++; }
    let q = a; for (let n = 0; n < 2; n++) { const b = new Float32Array(q.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; const p = (yy * w + (x + dx + w) % w) * 4, k = (dx || dy ? .06 : 1); for (let c = 0; c < 4; c++) b[o + c] += q[p + c] * k; } } q = b; }
    for (let o = 0; o < q.length; o += 4) { const k = q[o + 3]; for (let c = 0; c < 3; c++) out[o + c] = k ? q[o + c] / k : [200, 128, 0][c]; } const g = this.gl; this.tex('clime', w, h, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, out, true); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT); this.rugged(); }

  // ---------- rivers and lakes ----------
  channels(geo) { // every river and lake as a row of points: x, y and how wide the line is there
    const g = this.gl, elev = this.map.elev, { W, H, cell } = this.map, tall = (x, y) => { const c = cell[clamp(y | 0, 0, H - 1) * W + ((x | 0) + W) % W]; return c && elev ? elev[c - 1] : 0; }, all = []; let n = 0;
    for (const r of geo.rivers) if (r.p.length > 3) all.push([round(r.p), r.r]); for (const l of geo.lakes) if (l.p.length > 5) { const m = l.p.length, p = round(l.p[0] === l.p[m - 2] && l.p[1] === l.p[m - 1] ? l.p.slice(0, -2) : l.p, true); p.push(p[0], p[1]); all.push([p, 0]); }
    for (const [p] of all) n += p.length / 2; const a = new Float32Array(n * 3); n = 0;
    this.wets = all.map(([p, r]) => { const m = p.length / 2, o = { r, at: n, n: m, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 }, up = r && tall(p[0], p[1]) < tall(p[m * 2 - 2], p[m * 2 - 1]); for (let i = 0; i < m; i++, n++) { const x = a[n * 3] = p[i * 2], y = a[n * 3 + 1] = p[i * 2 + 1]; a[n * 3 + 2] = r ? .42 + .58 * Math.sqrt((up ? m - i : i + 1) / m) : 1; if (x < o.x0) o.x0 = x; if (x > o.x1) o.x1 = x; if (y < o.y0) o.y0 = y; if (y > o.y1) o.y1 = y; } o.big = Math.hypot(o.x1 - o.x0, o.y1 - o.y0); return o; }).sort((a, b) => a.r - b.r);
    this.lines = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, this.lines); g.bufferData(g.ARRAY_BUFFER, a, g.STATIC_DRAW); this.va = g.createVertexArray(); this.vb = g.createVertexArray(); g.bindVertexArray(this.vb); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 12, 0); g.bindVertexArray(this.va); for (const i of [0, 1]) { g.enableVertexAttribArray(i); g.vertexAttribDivisor(i, 1); }
    this.pool = g.createFramebuffer(); this.depth = g.createRenderbuffer(); this.ww = 0; this.ver++; this.need = true; }
  waters(w, h) { // draws what is in view into the mask. 1 if there is any
    const z = this.z, g = this.gl, W = this.map.W; if (!this.lines || this.plain) return 0;
    const X = this.vw / z / 2 + 3, Y = this.vh / z / 2 + 3, list = []; for (const o of this.wets) { const from = START[o.r], a = o.r ? clamp((z / from - .8) / .6, 0, 1) : clamp((o.big * z - 3) / 5, 0, 1); if (a <= 0 || o.y1 < this.y - Y || o.y0 > this.y + Y) continue; for (const s of [-W, 0, W]) if (o.x1 + s > this.x - X && o.x0 + s < this.x + X) list.push([o, s, a]); } if (!list.length) return 0;
    if (this.ww !== w || this.wh !== h) { this.tex('water', w, h, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, null); this.ww = w; this.wh = h; g.bindFramebuffer(g.FRAMEBUFFER, this.pool); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.t.water, 0); g.bindRenderbuffer(g.RENDERBUFFER, this.depth); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH24_STENCIL8, w, h); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_STENCIL_ATTACHMENT, g.RENDERBUFFER, this.depth); }
    g.bindFramebuffer(g.FRAMEBUFFER, this.pool); g.viewport(0, 0, w, h); g.clearColor(0, 0, 0, 0); g.clearStencil(0); g.clear(g.COLOR_BUFFER_BIT | g.STENCIL_BUFFER_BIT); g.enable(g.BLEND); g.blendEquation(g.MAX); g.blendFunc(g.ONE, g.ONE);
    // a lake is a fan of triangles that flips a bit: where it was flipped an odd number of times is inside
    const L = this.lake, R = this.riv, fans = () => { for (const [o, s, a] of list) if (!o.r) { g.uniform2f(L.u.center, this.x - s, this.y); g.uniform4f(L.u.ink, 0, a, 0, 0); g.drawArrays(g.TRIANGLE_FAN, o.at, o.n); } }; g.useProgram(L.p); g.bindVertexArray(this.vb); g.uniform2f(L.u.view, w, h); g.uniform1f(L.u.zoom, z * this.gd);
    g.enable(g.STENCIL_TEST); g.colorMask(false, false, false, false); g.stencilFunc(g.ALWAYS, 0, 1); g.stencilOp(g.KEEP, g.KEEP, g.INVERT); fans(); g.colorMask(true, true, true, true); g.stencilFunc(g.NOTEQUAL, 0, 1); g.stencilOp(g.KEEP, g.KEEP, g.KEEP); fans(); g.disable(g.STENCIL_TEST);
    g.useProgram(R.p); g.bindVertexArray(this.va); g.bindBuffer(g.ARRAY_BUFFER, this.lines); g.uniform2f(R.u.view, w, h); g.uniform1f(R.u.zoom, z * this.gd); g.uniform1f(R.u.dpr, this.gd); const shore = clamp(z * .6, .12, 1);
    for (const [o, s, a] of list) { g.vertexAttribPointer(0, 3, g.FLOAT, false, 12, o.at * 12); g.vertexAttribPointer(1, 3, g.FLOAT, false, 12, o.at * 12 + 12); g.uniform2f(R.u.center, this.x - s, this.y); g.uniform1f(R.u.wide, o.r ? (3.2 - .42 * o.r) * clamp(.34 + .2 * z, .35, 1.75) : 1.1); if (o.r) g.uniform4f(R.u.ink, a, 0, 0, 0); else g.uniform4f(R.u.ink, 0, a, a * shore, 0); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, o.n - 1); }
    g.disable(g.BLEND); g.blendEquation(g.FUNC_ADD); g.bindFramebuffer(g.FRAMEBUFFER, null); return 1; }

  // ---------- colors ----------
  paint(map) { // neighbours never share a color, and countries near each other differ clearly
    const { N, K, off, nb, home, X, Y } = map, w = new Float32Array(K * K), T = TONES.length, tl = TONES.map(lab), used = new Float32Array(T), size = new Float32Array(K), box = new Map();
    for (const L of map.era ? [map.own0, home] : [home]) for (let i = 0; i < N; i++) { const a = L[i]; size[a]++; for (let j = off[i]; j < off[i + 1]; j++) { const b = L[nb[j]]; if (b !== a) w[a * K + b] = Math.min(4, (w[a * K + b] || 1.6) + .08); } const t = (X[i] >> 6) + (Y[i] >> 6) * 64; let l = box.get(t); if (!l) box.set(t, l = new Set()); l.add(a); }
    for (const [t, l] of box) for (const d of [0, 1, 64, 65, 63]) for (const b of box.get(t + d) || []) for (const a of l) if (a !== b) { if (!w[a * K + b]) w[a * K + b] = w[b * K + a] = .22; }
    const like = tl.map(a => tl.map(b => .02 / (gap(a, b) ** 2 + .0009))), next = Array.from({ length: K }, (_, a) => { const l = []; for (let b = 0; b < K; b++) if (w[a * K + b]) l.push(b); return l; }); const hue = this.hue = new Int8Array(K).fill(-1), order = [...Array(K).keys()].sort((a, b) => size[b] - size[a]), first = map.C.map(c => (map.era ? FIRST39 : FIRST)[c.iso]);
    for (let round = 0; round < 7; round++) for (const a of order) { if (hue[a] >= 0) used[hue[a]] -= Math.sqrt(size[a]); let best = 0, bv = 1e9; for (let t = 0; t < T; t++) { let v = used[t] * .010 + (a * 7 + t * 5) % T * .02 - (first[a] === t ? 40 : 0); for (const b of next[a]) if (hue[b] >= 0) v += w[a * K + b] * like[t][hue[b]]; if (v < bv) { bv = v; best = t; } } hue[a] = best; used[best] += Math.sqrt(size[a]); }
    this.tone = []; for (let k = 0; k < K; k++) { const j = ((k * 37) % 11 - 5) * .009; this.tone[k] = TONES[hue[k]].map(v => Math.round(clamp(v * (1 + j), 0, 255))); }
    this.painted = map; }
  rgb(k) { return this.game && k === this.game.me ? IVORY : this.tone && this.tone[k] || [200, 200, 190]; }
  color(k) { return `rgb(${this.rgb(k).join()})`; }

  // ---------- views ----------
  setView(def) { this.def = def || null; this.needLab = this.need = true; if (this.game) this.tint(true); }
  get mode() { return this.old || 0; } set mode(m) { this.old = m; this.setView(m === 4 ? { id: 'land', by: 'land' } : null); } // the old numbered modes, until views.js takes over
  tint(all) { // colors of the countries, and the values of the cells in views by place
    const g = this.game, K = g.map.K, d = this.def, by = d ? d.by : '', to = this.palTo ??= new Float32Array(3072); for (let k = 0; k < K; k++) { const c = this.rgb(k), v = by === 'country' ? d.color(k) || c : c; for (let i = 0; i < 3; i++) { to[k * 4 + i] = v[i]; to[1024 + k * 4 + i] = c[i]; } to[k * 4 + 3] = to[1027 + k * 4] = 255; }
    if (by === 'cell') { const s = this.st, N = g.map.N; for (let i = 0; i < N; i++) { const v = d.value(i); s[i * 4 + 3] = v < 0 || v == null || v !== v ? 65535 : clamp(v, 0, 1) * 65534; } this.rows = [0, this.sh - 1];
      if (all) { const r = d.ramp.map(([p, c]) => [p, typeof c === 'string' ? hex(c) : c]); for (let i = 0, j = 0; i < 256; i++) { const p = i / 255; while (j < r.length - 2 && p > r[j + 1][0]) j++; const [a, x] = r[j], [b, y] = r[Math.min(j + 1, r.length - 1)], f = b > a ? clamp((p - a) / (b - a), 0, 1) : 0; for (let c = 0; c < 3; c++) to[2048 + i * 4 + c] = x[c] + (y[c] - x[c]) * f; } } } }

  // ---------- following the game ----------
  sync(game) {
    const now = performance.now(), fresh = this.game !== game || !this.A || this.still, ticked = game.t !== this.tick; if (this.game && this.game.map !== game.map) this.names = this._ranks = this._fits = null; /* other countries, other names and cities */ this.game = game; const map = game.map, { N } = map; if (this.homes !== map.home) this.raster(map); if (this.painted !== map) this.paint(map);
    if (!this.A || this.A.length !== N) { this.A = new Uint8Array(N); this.B = new Uint8Array(N); this.S = new Float32Array(N); this.S0 = new Float32Array(N); this.S1 = new Float32Array(N); this.V = new Float32Array(N); this.V1 = new Float32Array(N); this.how = new Uint8Array(N); this.run = []; }
    this.tick = game.t; const { ctl, own, alt, prog, hold } = game, { A, B, S, S1, V, V1, how } = this, home = map.home, turned = []; if (fresh) this.run.length = 0;
    for (let i = 0; i < N; i++) {
      const c = ctl[i], o = own[i], p = alt[i] === 255 ? 0 : prog[i], x = p > 0 ? alt[i] : o !== c ? o : 255, v = x === o ? Math.ceil(64 - hold[i] * 64) / 64 : 0;
      if (fresh) { A[i] = c; B[i] = x; S[i] = S1[i] = p; V[i] = V1[i] = v; how[i] = 0; this.write(i); continue; }
      if (!how[i] && A[i] === c && B[i] === x && S[i] === p && V[i] === v) continue;
      const a = A[i], b = B[i]; this.aim(i, c, x, p, v, ticked); if (a !== A[i] || b !== B[i]) turned.push(i);
    }
    if (fresh) this.rows = [0, this.sh - 1]; if (fresh) { this.fullGrid = true; this.around(map); } else if (turned.length) this.around(map, turned);
    let q = 0; for (const a of game.c) for (const b of a.enemies) q = (q * 31 + a.i * 257 + b + 1) | 0; if (q !== this.wsig) { this.wsig = q; this.wars.fill(0); for (const a of game.c) for (const b of a.enemies) this.wars[b * 256 + a.i] = this.wars[a.i * 256 + b] = 1; const g = this.gl; this.tex('wars', 256, 256, g.R8UI, g.RED_INTEGER, g.UNSIGNED_BYTE, this.wars); this.ver++; }
    if (fresh || !(now - this.tinted < 250)) { this.tint(fresh); this.tinted = now; } if (fresh) this.snapPal = true; this.need = true;
  }
  aim(i, c, x, p, v, ticked) { // where the shown share of a cell should go from here. A holds 1-S of it, B holds S
    const { A, B, S, S0, S1, V1, how } = this; if (S[i] > .5) { const a = A[i]; A[i] = B[i]; B[i] = a; S[i] = 1 - S[i]; } let t;
    if (c === A[i]) { if (B[i] !== x && (S[i] < .04 || B[i] === 255)) { if (x !== 255 || S[i] === 0) { B[i] = x; if (x === 255) S[i] = 0; } } t = B[i] === x ? p : 0; }
    else { if (c !== B[i]) { B[i] = c; S[i] = 0; } t = x === A[i] ? 1 - p : 1; }
    const d = Math.abs(t - S[i]); S0[i] = S[i]; S1[i] = t; V1[i] = v; const h = d < 1e-6 && Math.abs(this.V[i] - v) < 1e-3 ? 0 : ticked && d < .3 ? 1 : 2; if (!h) { S[i] = t; this.V[i] = v; } if (h && !how[i]) this.run.push(i); how[i] = h; this.write(i); }
  write(i) { const j = i * 4, s = this.st, r = this.rows ??= [1e9, -1], y = i >> 8; s[j] = this.A[i] | this.B[i] << 8; s[j + 1] = this.S[i] * 65535; s[j + 2] = this.game.map.home[i] | Math.round(this.V[i] * 127) << 8 | this.small[i] << 15; if (y < r[0]) r[0] = y; if (y > r[1]) r[1] = y; }
  around(map, list) { // which countries (up to four) hold or claim land around each knot of the coarse grid. Only knots near changed land have any. Works on the cells of the list, or on all
    const { X, Y, N, H, W, cell } = map, w = this.gw, h = this.gh, t = this.ids, { A, B } = this, home = map.home;
    if (this.grid?.map !== map) { // the cell on every knot, the knots of every cell, and for each knot the cells near it that lie on none
      const c = new Uint16Array(w * h), at = new Int32Array(N + 2), head = new Uint16Array(w * h), link = new Uint16Array(N); for (let y = 0, n = 0; y < h; y++) for (let x = 0; x < w; x++, n++) { const v = c[n] = cell[Math.min(H - 1, y * 6 + 3) * W + x * 6 + 3]; if (v) at[v + 1]++; }
      for (let i = 0; i <= N; i++) at[i + 1] += at[i]; const l = new Int32Array(at[N + 1]); for (let n = 0; n < c.length; n++) if (c[n]) l[at[c[n]]++] = n; for (let i = 0; i < N; i++) if (at[i] === at[i + 1]) { const n = (Y[i] / 6 | 0) * w + (X[i] / 6 | 0); link[i] = head[n]; head[n] = i + 1; } this.grid = { map, knot: c, first: at, spot: l, head, link, seen: new Uint8Array(w * h) }; }
    const { knot, first, spot, head, link, seen } = this.grid, todo = [], touch = n => { const y = n / w | 0, x = n % w; for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (let d = -1; d < 2; d++) { const q = v * w + (x + d + w) % w; if (!seen[q]) { seen[q] = 1; todo.push(q); } } }, odd = i => A[i] !== home[i] || B[i] !== 255;
    if (!list) { t.fill(255); list = []; for (let i = 0; i < N; i++) if (odd(i)) list.push(i); } for (const i of list) { if (first[i] === first[i + 1]) touch((Y[i] / 6 | 0) * w + (X[i] / 6 | 0)); else for (let j = first[i]; j < first[i + 1]; j++) touch(spot[j]); }
    const by = [], lost = []; let lo = h, hi = -1; for (const q of todo) { seen[q] = 0; const y = q / w | 0, x = q % w, o = q * 4; let n = o; t[o] = t[o + 1] = t[o + 2] = t[o + 3] = 255; if (y < lo) lo = y; if (y > hi) hi = y; by.length = lost.length = 0; const add = c => { if (n < o + 4 && t[o] !== c && t[o + 1] !== c && t[o + 2] !== c) t[n++] = c; };
      for (const [dx, dy] of NINE) { const v = y + dy; if (v < 0 || v >= h) continue; const p = v * w + (x + dx + w) % w; if (knot[p]) by.push(knot[p] - 1); for (let e = head[p]; e; e = link[e - 1]) by.push(e - 1); }
      for (const i of by) if (odd(i)) { add(A[i]); lost.push(home[i]); } if (n === o) continue; for (const i of by) if (!odd(i) && lost.includes(home[i])) add(home[i]); for (const i of by) if (B[i] !== 255) add(B[i]); }
    if (this.fullGrid) { lo = 0; hi = h - 1; this.fullGrid = false; } if (hi >= lo) { const g = this.gl; g.activeTexture(g.TEXTURE0 + UNIT.indexOf('near')); g.texSubImage2D(g.TEXTURE_2D, 0, 0, lo, w, hi - lo + 1, g.RGBA_INTEGER, g.UNSIGNED_BYTE, t, lo * w * 4); this.ver++; } }
  ease(now) { // between two ticks shares move in step with the game, sudden changes take half a second
    const dt = clamp((now - (this.last || now)) / 1000, 0, .1), k = this.still ? 1 : 1 - Math.exp(-dt / .14), f = this.still ? 1 : clamp(this.frac ?? 1, 0, 1), { S, S0, S1, V, V1, how, run } = this; this.last = now; let n = 0, busy = false;
    for (const i of run) { if (!how[i]) continue; const s = S[i], v = V[i]; V[i] += (V1[i] - V[i]) * k; if (how[i] === 1) S[i] = S0[i] + (S1[i] - S0[i]) * f; else { S[i] += (S1[i] - S[i]) * k; if (Math.abs(S1[i] - S[i]) < .004) S[i] = S1[i]; else busy = true; } if (Math.abs(V1[i] - V[i]) < .01) V[i] = V1[i]; else busy = true; if (S[i] !== s || V[i] !== v) this.write(i);
      if (S[i] === S1[i] && V[i] === V1[i] && (how[i] === 2 || f >= 1)) how[i] = 0; else run[n++] = i; } run.length = n;
    // colors of the countries fade when the view changes
    if (this.palTo) { const p = this.palNow ??= new Float32Array(3072), q = this.snapPal || this.still ? 1 : 1 - Math.exp(-dt / .09); this.snapPal = false; let moved = false; for (let i = 0; i < 3072; i++) { const d = this.palTo[i] - p[i]; if (d) { p[i] = Math.abs(d) < .6 ? this.palTo[i] : p[i] + d * q; moved = true; if (p[i] !== this.palTo[i]) busy = true; } } if (moved) { this.pal.set(p); const g = this.gl; this.tex('pal', 256, 3, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, this.pal); this.ver++; } }
    const by = this.def ? this.def.by : ''; ['cell', 'land'].forEach((b, i) => { const t = by === b ? 1 : 0, d = t - this.show[i]; if (d) { this.show[i] = this.still || Math.abs(d) < .02 ? t : this.show[i] + d * (1 - Math.exp(-dt / .09)); this.ver++; if (this.show[i] !== t) busy = true; } });
    if (this.ready && this.bump < 1) { this.bump = this.still ? 1 : Math.min(1, this.bump + dt * 2); this.ver++; busy = this.bump < 1 || busy; }
    // the season moves slowly on the screen even when years fly by, so that snow never flickers
    { const t = 2 * Math.PI * (this.game.t / 120 - .55), k = this.still || !this.sun ? 1 : 1 - Math.exp(-dt / 1.6), s = this.sun ??= [0, 0]; s[0] += (Math.cos(t) - s[0]) * k; s[1] += (Math.sin(t) - s[1]) * k; const v = Math.round(s[0] * 400) / 400; if (v !== this.winter) { this.winter = v; this.ver++; } }
    if (this.rows) { const [a, b] = this.rows, g = this.gl; this.rows = null; if (b >= a) { g.activeTexture(g.TEXTURE0 + UNIT.indexOf('state')); g.texSubImage2D(g.TEXTURE_2D, 0, 0, a, 256, b - a + 1, g.RGBA_INTEGER, g.UNSIGNED_SHORT, this.st, a * 1024); this.ver++; } }
    return busy; }

  // ---------- the camera ----------
  size() { // d: dots per pixel for names and soldiers. gd: for the ground, fewer when the phone is slow
    const rw = this.el.offsetWidth, rh = this.el.offsetHeight, d = Math.min(2, devicePixelRatio || 1); if (!rw || !rh) return; this.d = d; this.gd = d * STEPS[this.step]; this.vw = rw; this.vh = rh;
    for (const c of [this.el, this.lab, this.top]) { const f = c === this.el ? this.gd : d, w = Math.round(rw * f), h = Math.round(rh * f); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; this.need = this.needLab = true; this.sig = ''; } } this.clampView(); }
  clampView() { const { W, H } = this.map, min = Math.max(this.vh * .55 / H, this.vw / W * .9, .2); this.z = Math.min(8, Math.max(min, this.z)); this.x = (this.x % W + W) % W; const m = this.vh / this.z * .5, lo = Math.min(H / 2, m - this.inset.t / this.z), hi = Math.max(H / 2, H - m + this.inset.b / this.z); this.y = Math.min(hi, Math.max(lo, this.y)); }
  toMap(sx, sy) { return [this.x + (sx - this.vw / 2) / this.z, this.y + (sy - this.vh / 2) / this.z]; }
  sx(x) { const W = this.map.W; let v = x - this.x; if (v > W / 2) v -= W; if (v < -W / 2) v += W; return v * this.z + this.vw / 2; }
  sy(y) { return (y - this.y) * this.z + this.vh / 2; }
  pick(sx, sy) { const { W, H, cell } = this.map, [x, y] = this.toMap(sx, sy); for (let r = 0; r <= 8 / this.z + 1; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const yy = Math.floor(y + dy); if (yy < 0 || yy >= H) continue; const c = cell[yy * W + (Math.floor(x + dx) % W + W) % W]; if (c) return c - 1; } return -1; }
  near(list, sx, sy, r) { let b = null, bd = r * r; for (const p of list) { const t = p.t, d = Math.min((p.x - sx) ** 2 + (p.y - sy) ** 2, t && Math.abs(t[0] - sx) < t[2] && Math.abs(t[1] - sy) < t[3] ? 80 : 1e9); if (d < bd) { bd = d; b = p; } } return b; }
  zoomAt(sx, sy, f) { const [x, y] = this.toMap(sx, sy); this.goal = null; this.z *= f; this.clampView(); this.x = x - (sx - this.vw / 2) / this.z; this.y = y - (sy - this.vh / 2) / this.z; this.clampView(); this.need = true; }
  focus(k, z) { if (!this.names) this.labels(); const n = this.names.find(v => v.k === k && !v.sub); if (!n) return; const i = this.inset, w = this.vw - i.l - i.r, h = this.vh - i.t - i.b, { game } = this, q = game.map.era ? game.home0(k) : -1; if (q >= 0 && game.ctl[q] === k && Math.hypot(game.bend(game.map.X[q] - n.x), game.map.Y[q] - n.y) > 300) return this.go(game.map.X[q], game.map.Y[q], Math.min(z || 2, 2)); // in other times a wide country is shown around its capital
    this.go(n.x, n.y, Math.min(z || 2.4, Math.max(.5, Math.min(w * .55 / n.w, h * .55 / (n.n / (n.w / 8) * 8 + 8))))); }
  go(x, y, z) { const W = this.map.W, i = this.inset; let gx = x + (i.r - i.l) / 2 / z, dx = gx - this.x; if (dx > W / 2) gx -= W; if (dx < -W / 2) gx += W; this.goal = { x: gx, y: y + (i.b - i.t) / 2 / z, z, x0: this.x, y0: this.y, z0: this.z, t: performance.now() }; if (this.still) this.glide(Infinity); this.need = true; }
  glide(now) { const g = this.goal; if (!g) return; const k = Math.min(1, (now - g.t) / 420), e = 1 - (1 - k) ** 3; this.z = g.z0 * (g.z / g.z0) ** e; const q = Math.abs(g.z - g.z0) < 1e-6 ? e : (1 / this.z - 1 / g.z0) / (1 / g.z - 1 / g.z0); this.x = g.x0 + (g.x - g.x0) * q; this.y = g.y0 + (g.y - g.y0) * q; if (k >= 1) { this.goal = null; this.clampView(); } this.need = true; }

  // ---------- drawing ----------
  draw() {
    if (this.lost || !this.game) return; const g = this.gl, d = this.gd, m = this.map, now = performance.now(), w = this.el.width, h = this.el.height; if (this.ease(now)) this.more = true; // only the ground goes on changing, so names stay as they are
    // stripes stick to the land while the map is dragged and keep their width on the screen
    if (this.px != null) { let dx = this.x - this.px; if (dx > m.W / 2) dx -= m.W; if (dx < -m.W / 2) dx += m.W; this.phase = (this.phase + (dx * .454 + (this.y - this.py) * .891) * this.z / 8) % 1 || 0; } this.px = this.x; this.py = this.y;
    const sig = [this.x, this.y, this.z, w, h, this.sel, this.game.me, this.ver].join(); if (sig === this.sig) return; this.sig = sig;
    const wet = this.waters(w, h); g.bindVertexArray(this.vao); g.bindFramebuffer(g.FRAMEBUFFER, null); g.disable(g.BLEND); g.viewport(0, 0, w, h); const { p, u } = this.ground; g.useProgram(p);
    g.uniform2f(u.size, m.W, m.H); g.uniform2f(u.center, this.x, this.y); g.uniform2f(u.view, w, h); g.uniform1f(u.zoom, this.z * d); g.uniform1f(u.dpr, d); g.uniform1f(u.phase, this.phase); g.uniform1f(u.bump, this.bump); g.uniform2f(u.show, ...this.show); g.uniform1f(u.wet, wet); g.uniform1f(u.winter, this.winter); g.uniform1i(u.me, this.game.me); g.uniform1i(u.sel, this.sel);
    const first = this.tried !== p; if (first) for (let i = 0; i < 9 && g.getError(); i++); g.drawArrays(g.TRIANGLES, 0, 3); this.drawn = (this.drawn || 0) + 1;
    if (first) { this.tried = p; if (!this.arrived(w, h) && this.easy('the first picture failed')) { this.sig = ''; return this.draw(); } } if (!this.loading) this.load(); this.pace(now);
  }
  arrived(w, h) { // did the first picture of a program arrive? Nothing on the map is black
    const g = this.gl, b = new Uint8Array(4); if (g.getError() && !g.isContextLost()) return false; for (const [x, y] of [[.5, .5], [.2, .6], [.8, .3]]) { g.readPixels(w * x | 0, h * y | 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, b); if (b[0] + b[1] + b[2] > 30) return true; } return g.isContextLost(); }

  // ---------- keeping pace: a phone that draws slowly gets a coarser ground, names and soldiers stay sharp ----------
  pace(now) { // asks the graphics chip when it is done with a picture, five times a second at most
    const g = this.gl; if (!this.auto || this.fence || now - this.asked < 200 || now < this.calm) return; this.asked = now; const f = this.fence = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!f) return; g.flush(); let busy = 0;
    const look = () => { if (this.fence !== f) return; const t = performance.now() - now; if (!this.lost && t < 1500 && g.getSyncParameter(f, g.SYNC_STATUS) !== g.SIGNALED) { busy = t; setTimeout(look, 4); return; } this.fence = null; if (!this.lost) { g.deleteSync(f); this.felt(busy, t); } }; setTimeout(look, 4); }
  felt(busy, done) { // busy: still at work after so many ms. Coarser after about a second of slow pictures, finer again only after a long good time, and later each time that was a mistake
    const now = performance.now(), late = !this.blind && this.beat > 45 && this.work < this.beat * .5; if (now < this.calm) return; if (busy > 1200 && this.beat < 40) { this.auto = false; return; } // late: pictures come slowly though the page has little to do. The last line: the page runs well, so the answer is wrong
    if (busy > Math.max(22, .8 * Math.min(34, this.beat)) || late) this.bad += Math.max(busy, this.beat) > 80 ? 2 : 1; else this.bad = Math.max(0, this.bad - .5); if (busy && done > 10 || this.beat > 40 || !this.step) this.fine = now;
    if (this.bad >= 5) { this.bad = 0; this.fine = now; if (this.rose) { this.rose = false; this.wait = Math.min(6e5, this.wait * 3); } if (!this.step) this.was = this.beat;
      if (busy <= 22 && this.step === 2 && this.beat > this.was * .85) { this.blind = true; this.step = 0; } else if (this.step < STEPS.length - 1) this.step++; else if (busy > 45 || this.beat > 70) this.easy('too slow'); } // blind: two steps did not help, so something else is slow
    else if (this.plain && !this.weak && this.beat < 40 && now - this.eased > this.retry) { this.retry *= 3; this.full(); return; } else if (now - this.fine > this.wait) { this.fine = now; this.step--; this.rose = true; } else return; this.need = true; try { localStorage.setItem(PACE, this.step); } catch {} }
}
window.MapView = MapView;
})();
