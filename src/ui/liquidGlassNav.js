export function createLiquidGlassNav(stage, initialCanvas, tabs, options) {
  'use strict';
  const W = 840, H = 196, CY = 107;
  let canvas = initialCanvas;
  const abort = new AbortController();
  const listen = (element, type, fn) => element.addEventListener(type, fn, {signal:abort.signal});
  const buttons = [...tabs.querySelectorAll('[data-tab]')];
  const labels = options.labels;
  const fontSize = labels.length > 5 ? 19 : 34;
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = `500 ${fontSize}px -apple-system, BlinkMacSystemFont, Arial, sans-serif`;
  const weights = labels.map(label => measure.measureText(label).width + (labels.length > 5 ? 22 : 52));
  const total = weights.reduce((a,b)=>a+b,0);
  let cursor=59;
  const centers=weights.map(w=>{const cell=w/total*742;const center=cursor+cell/2;cursor+=cell;return center;});
  const widths=weights.map(w=>Math.max(72,w/total*742-12));
  buttons.forEach((b,i)=>{const cell=weights[i]/total*100;b.style.width=`${cell}%`;b.style.left=`${weights.slice(0,i).reduce((a,b)=>a+b,0)/total*100}%`;});
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const source = document.createElement('canvas');
  const ctx = source.getContext('2d', {willReadFrequently:true});
  const lensSurface = document.createElement('canvas');
  const lensContext = lensSurface.getContext('2d');
  let sourcePixels;
  let ratio = 1, selected = Math.max(0,options.selected), down = false, pointerId = null, offset = 0;
  let x = centers[selected], vx = 0, targetX = x;
  let lift = 0, vl = 0, targetLift = 0;
  let width = widths[selected], vw = 0;
  let lastTime = 0, frame = 0, dirty = true;
  let textureKey = '', gl, program, texture, uniforms, fallback;

  const vertex = `
    attribute vec2 a_position;
    varying vec2 uv;
    void main(){ uv=vec2((a_position.x+1.)*.5,(1.-a_position.y)*.5); gl_Position=vec4(a_position,0.,1.); }
  `;
  const fragment = `
    precision highp float;
    varying vec2 uv;
    uniform sampler2D u_source;
    uniform vec2 u_center;
    uniform vec2 u_size;
    uniform float u_lift;
    uniform float u_pixel;
    float capsule(vec2 p,vec2 size){
      float r=size.y*.5;
      return length(vec2(max(abs(p.x)-(size.x*.5-r),0.),p.y))-r;
    }
    vec3 sampleAt(vec2 p){vec4 c=texture2D(u_source,clamp(p/vec2(840.,196.),vec2(0.),vec2(1.)));return mix(vec3(1.),c.rgb,c.a);}
    void main(){
      vec2 p=uv*vec2(840.,196.);
      vec3 base=sampleAt(p);
      vec2 local=p-u_center;
      float sd=capsule(local,u_size);
      float aa=max(.48,u_pixel*.6);
      float mask=1.-smoothstep(-aa,aa,sd);
      float shadowDistance=capsule(local-vec2(0.,8.),u_size-vec2(3.));
      float shadow=exp(-max(shadowDistance,0.)/7.)*.16*u_lift;
      base*=1.-shadow;
      if(mask>.001 && u_lift>.001){
        float radius=u_size.y*.5;
        vec2 axis=vec2(clamp(local.x,-u_size.x*.5+radius,u_size.x*.5-radius),0.);
        vec2 radial=local-axis;
        vec2 normal=radial/max(length(radial),.001);
        float inset=max(-sd,0.);
        float edge=pow(1.-clamp(inset/24.,0.,1.),2.2);
        float refraction=(13.5*edge+.7*exp(-inset/18.))*u_lift;
        vec2 lookup=p-normal*refraction-local*.008*u_lift;
        float dispersion=2.7*pow(edge,1.35)*u_lift;
        vec3 glass=vec3(sampleAt(lookup+normal*dispersion).r,sampleAt(lookup).g,sampleAt(lookup-normal*dispersion).b);
        glass=mix(glass,vec3(1.),.018*u_lift);
        float topBand=exp(-pow((local.y+radius-16.)/12.,2.))*.10;
        float edgeShade=exp(-inset/5.)*.065;
        glass*=1.-(topBand+edgeShade)*u_lift;
        float innerShine=exp(-pow((inset-3.1)/1.15,2.))*.80;
        glass=mix(glass,vec3(1.),innerShine*u_lift);
        float angle=atan(normal.y,normal.x);
        float tint=sin(angle*2.+.65);
        vec3 rim=vec3(.60+.09*tint,.62+.035*tint,.64-.09*tint);
        float rimLine=exp(-pow((inset-.85)/.85,2.))*.69*u_lift;
        glass=mix(glass,rim,rimLine);
        float caustic=exp(-pow((inset-5.)/2.5,2.))*.16*u_lift;
        glass+=vec3(.72,.86,1.)*caustic*(.35+.65*max(normal.y,0.));
        base=mix(base,glass,mask*u_lift);
      }
      // The outer polished edge catches a narrow, white highlight.
      float outer=exp(-pow((sd-.55)/.48,2.))*.62*u_lift;
      base=mix(base,vec3(1.),outer);
      float alpha=max(texture2D(u_source,uv).a,max(shadow,mask*u_lift));gl_FragColor=vec4(clamp(base,0.,1.),alpha);
    }
  `;

  function initGPU() {
    try {
      gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
      if (!gl) throw new Error('No WebGL');
      const shader = (type, text) => {
        const s = gl.createShader(type); gl.shaderSource(s,text); gl.compileShader(s);
        if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      program = gl.createProgram();
      gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));
      gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment)); gl.linkProgram(program);
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error('Glass shader');
      gl.useProgram(program);
      const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
      const a = gl.getAttribLocation(program,'a_position');
      gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
      texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      uniforms = Object.fromEntries(['u_source','u_center','u_size','u_lift','u_pixel'].map(k=>[k,gl.getUniformLocation(program,k)]));
      gl.uniform1i(uniforms.u_source,0);canvas.dataset.renderer='webgl';
      listen(canvas,'webglcontextlost', e => { e.preventDefault(); useFallback(); resize(); });
    } catch { useFallback(); }
  }

  function useFallback() {
    if(gl){const replacement=document.createElement('canvas');replacement.setAttribute('aria-hidden','true');canvas.replaceWith(replacement);canvas=replacement;}
    gl=null; fallback=canvas.getContext('2d');canvas.dataset.renderer='canvas2d';
  }

  function roundRect(c,x,y,w,h,r) {
    r=Math.min(r,w/2,h/2);
    c.beginPath();
    c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);
    c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();
  }

  function drawSource(scale) {
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,W,H);
    ctx.save();ctx.translate(420,CY);ctx.scale(scale,scale);ctx.translate(-420,-CY);
    ctx.save();ctx.shadowColor='rgba(0,0,0,.026)';ctx.shadowBlur=19;ctx.shadowOffsetY=9;
    roundRect(ctx,59,62,742,90,45);ctx.fillStyle='#fefefe';ctx.fill();ctx.restore();
    const track=ctx.createLinearGradient(0,62,0,152);
    track.addColorStop(0,'#fff');track.addColorStop(.28,'#f9f9f9');track.addColorStop(1,'#fefefe');
    roundRect(ctx,59,62,742,90,45);ctx.fillStyle=track;ctx.fill();
    ctx.lineWidth=.85;ctx.strokeStyle='#d5d5d5';ctx.stroke();
    roundRect(ctx,60.5,63.5,739,87,43.5);ctx.strokeStyle='rgba(255,255,255,.95)';ctx.stroke();
    if(lift<.999 && (options.selected>=0||down)){
      ctx.globalAlpha=Math.max(0,1-lift*1.65);
      roundRect(ctx,x-width*.5,CY-36,width,72,36);
      const pill=ctx.createLinearGradient(0,71,0,143);
      pill.addColorStop(0,'#e4e4e4');pill.addColorStop(1,'#e9e9e9');
      ctx.fillStyle=pill;ctx.fill();ctx.globalAlpha=1;
    }
    ctx.textAlign='center';ctx.textBaseline='alphabetic';
    // On Apple devices this resolves to the same system typeface as the reference.
    for(let i=0;i<labels.length;i++){
      ctx.font=`${selected===i?600:500} ${fontSize}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`;
      ctx.fillStyle=selected===i&&(options.selected>=0||down)?'#0084e7':'#151515';
      ctx.fillText(labels[i],centers[i],118.6);
    }
    if(options.badges)labels.forEach((_,i)=>{
      const count=options.badges[i];if(!count)return;
      ctx.fillStyle='#ff3b30';roundRect(ctx,centers[i]+widths[i]*.28,CY-32,26,22,11);ctx.fill();
      ctx.fillStyle='#fff';ctx.font='600 15px -apple-system, Arial, sans-serif';ctx.fillText(count>99?'99+':String(count),centers[i]+widths[i]*.28+13,CY-16);
    });
    ctx.restore();
    if(!gl)sourcePixels=ctx.getImageData(0,0,source.width,source.height);
  }

  function drawFallback(scale,centerX,lensW,lensH) {
    const c=fallback;
    c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,W,H);
    c.drawImage(source,0,0,W,H);
    if(lift<.001)return;
    const l=Math.max(0,Math.min(1,lift)), radius=lensH/2;
    c.save();
    roundRect(c,centerX-lensW/2,CY-radius,lensW,lensH,radius);
    c.rect(0,0,W,H);c.clip('evenodd');
    roundRect(c,centerX-lensW/2,CY-radius,lensW,lensH,radius);
    c.shadowColor=`rgba(0,0,0,${.17*l})`;c.shadowBlur=14*ratio;c.shadowOffsetY=8*ratio;
    c.fillStyle='#fff';c.fill();c.restore();
    const left=Math.floor((centerX-lensW/2-2)*ratio)/ratio;
    const top=Math.floor((CY-radius-2)*ratio)/ratio;
    const pw=Math.ceil((lensW+4)*ratio),ph=Math.ceil((lensH+4)*ratio);
    if(lensSurface.width!==pw||lensSurface.height!==ph){lensSurface.width=pw;lensSurface.height=ph;}
    const output=lensContext.createImageData(pw,ph),data=output.data;
    const src=sourcePixels.data,sw=sourcePixels.width,sh=sourcePixels.height;
    const aa=Math.max(.48,.6/ratio);
    function sample(px,py,ch){
      const sx=Math.max(0,Math.min(sw-1.001,px*ratio-.5));
      const sy=Math.max(0,Math.min(sh-1.001,py*ratio-.5));
      const ix=Math.floor(sx),iy=Math.floor(sy),fx=sx-ix,fy=sy-iy;
      const a=(iy*sw+ix)*4+ch,b=a+sw*4;
      const read=k=>src[k]*(src[k-ch+3]/255)+255*(1-src[k-ch+3]/255);return (read(a)*(1-fx)+read(a+4)*fx)*(1-fy)+(read(b)*(1-fx)+read(b+4)*fx)*fy;
    }
    for(let j=0;j<ph;j++)for(let i=0;i<pw;i++){
      const px=left+(i+.5)/ratio,py=top+(j+.5)/ratio;
      const dx=px-centerX,dy=py-CY;
      const axis=Math.max(-lensW/2+radius,Math.min(lensW/2-radius,dx));
      const rx=dx-axis,len=Math.hypot(rx,dy),sd=len-radius;
      if(sd>aa)continue;
      const nx=rx/Math.max(len,.001),ny=dy/Math.max(len,.001),inset=Math.max(-sd,0);
      const edge=Math.pow(1-Math.min(inset/24,1),2.2);
      const refract=(13.5*edge+.7*Math.exp(-inset/18))*l;
      const lx=px-nx*refract-dx*.008*l,ly=py-ny*refract-dy*.008*l;
      const dispersion=2.7*Math.pow(edge,1.35)*l;
      const shade=(Math.exp(-Math.pow((dy+radius-16)/12,2))*.10+Math.exp(-inset/5)*.065)*l;
      const shine=Math.exp(-Math.pow((inset-3.1)/1.15,2))*.80*l;
      const tint=Math.sin(Math.atan2(ny,nx)*2+.65);
      const rim=[.60+.09*tint,.62+.035*tint,.64-.09*tint];
      const rimAlpha=Math.exp(-Math.pow((inset-.85)/.85,2))*.69*l;
      const caustic=Math.exp(-Math.pow((inset-5)/2.5,2))*.16*l*(.35+.65*Math.max(ny,0));
      const idx=(j*pw+i)*4;
      for(let ch=0;ch<3;ch++){
        const shift=ch===0?dispersion:ch===2?-dispersion:0;
        let value=sample(lx+nx*shift,ly+ny*shift,ch);
        value=(value*(1-.018*l)+255*.018*l)*(1-shade);
        value=value*(1-shine)+255*shine;
        value=value*(1-rimAlpha)+rim[ch]*255*rimAlpha;
        data[idx+ch]=Math.min(255,value+[.72,.86,1][ch]*255*caustic);
      }
      const coverage=Math.max(0,Math.min(1,(aa-sd)/(aa*2)));
      data[idx+3]=255*coverage*l;
    }
    lensContext.putImageData(output,0,0);
    c.drawImage(lensSurface,left,top,pw/ratio,ph/ratio);
  }

  function render() {
    const l=Math.max(0,Math.min(1,lift));
    const scale=1+.04*l;
    const centerX=420+(x-420)*scale;
    const stretch=Math.min(Math.abs(vx)/3200,.065)*l;
    const lensW=(width+36*l)*scale*(1+stretch);
    const lensH=(72+32*l)*scale*(1-stretch*.35);
    const key=[selected,scale.toFixed(5),l<.62?x.toFixed(3):'',l<.62?width.toFixed(3):'',l.toFixed(5)].join(':');
    if(dirty||key!==textureKey){
      drawSource(scale);textureKey=key;dirty=false;
      if(gl){gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);}
    }
    if(gl){
      gl.uniform2f(uniforms.u_center,centerX,CY);gl.uniform2f(uniforms.u_size,lensW,lensH);
      gl.uniform1f(uniforms.u_lift,l);gl.uniform1f(uniforms.u_pixel,1/ratio);
      gl.drawArrays(gl.TRIANGLES,0,6);
    }else drawFallback(scale,centerX,lensW,lensH);
  }

  function tick(time) {
    const dt=Math.min((time-(lastTime||time-16.67))/1000,.032);lastTime=time;
    const steps=3, h=dt/steps;
    for(let i=0;i<steps;i++){
      vx+=((targetX-x)*560-vx*32)*h;x+=vx*h;
      vl+=((targetLift-lift)*440-vl*29)*h;lift+=vl*h;
      vw+=((widths[selected]-width)*440-vw*30)*h;width+=vw*h;
    }
    const moving=Math.abs(targetX-x)>.015||Math.abs(vx)>.03||Math.abs(targetLift-lift)>.0001||Math.abs(vl)>.001||Math.abs(width-widths[selected])>.02||Math.abs(vw)>.03;
    if(!moving){x=targetX;vx=0;lift=targetLift;vl=0;width=widths[selected];vw=0;}
    render();
    frame=moving?requestAnimationFrame(tick):0;
    if(!moving)lastTime=0;
  }
  function wake() {if(!frame)frame=requestAnimationFrame(tick);}
  function resize() {
    const bounds=stage.getBoundingClientRect();
    ratio=Math.max(.5,Math.min(gl?3:1.5,(window.devicePixelRatio||1)*bounds.width/W));
    source.width=canvas.width=Math.round(W*ratio);source.height=canvas.height=Math.round(H*ratio);
    if(gl)gl.viewport(0,0,canvas.width,canvas.height);
    dirty=true;render();
  }
  function nearest(at){return centers.reduce((best,c,i)=>Math.abs(at-c)<Math.abs(at-centers[best])?i:best,0);}
  function select(index,focus=false) {
    if(index!==selected){
      selected=index;dirty=true;
      buttons.forEach((b,i)=>{b.classList.toggle('is-over',i===index);});
    }
    if(focus)buttons[index].focus({preventScroll:true});
  }
  function position(e){
    const r=stage.getBoundingClientRect();
    const scaled=(e.clientX-r.left)*W/r.width;
    return 420+(scaled-420)/(1+.04*Math.max(0,Math.min(1,lift)));
  }
  function drag(e){
    const at=position(e)-offset;
    const lo=centers[0],hi=centers[centers.length-1];
    targetX=at<lo?lo+(at-lo)*.12:at>hi?hi+(at-hi)*.12:at;
    select(nearest(targetX));if(down){vx=(targetX-x)*30;x=targetX;}wake();
  }
  listen(tabs,'pointerdown', e=>{
    if(down||e.button!==0)return;
    down=true;pointerId=e.pointerId;
    const at=position(e);
    offset=Math.abs(at-x)<width*.5?at-x:0;
    targetLift=reduced?0:1;
    tabs.setPointerCapture(pointerId);drag(e);e.preventDefault();
  });
  listen(tabs,'pointermove',e=>{if(down&&e.pointerId===pointerId){drag(e);e.preventDefault();}});
  function release(e){
    if(!down||(e&&e.pointerId!==pointerId))return;
    down=false;targetLift=0;targetX=centers[selected];
    if(e?.type==='pointerup')options.onSelect(selected);else {select(Math.max(0,options.selected));targetX=centers[selected];}
    if(tabs.hasPointerCapture(pointerId))tabs.releasePointerCapture(pointerId);
    pointerId=null;offset=0;wake();
  }
  listen(tabs,'pointerup',release);
  listen(tabs,'pointercancel',release);
  listen(tabs,'lostpointercapture',()=>{if(down)release();});
  listen(window,'blur',()=>release());
  listen(tabs,'keydown',e=>{
    let index=selected;
    if(e.key==='ArrowRight')index=(selected+1)%labels.length;
    else if(e.key==='ArrowLeft')index=(selected+labels.length-1)%labels.length;
    else if(e.key==='Home')index=0;
    else if(e.key==='End')index=labels.length-1;
    else return;
    e.preventDefault();select(index,true);targetX=centers[index];options.onSelect(index);
    if(reduced){x=targetX;vx=0;dirty=true;render();}else wake();
  });
  buttons.forEach((b,i)=>listen(b,'click',e=>{
    if(e.detail!==0){e.preventDefault();return;}
    select(i);targetX=centers[i];options.onSelect(i);wake();
  }));
  initGPU();const observer=new ResizeObserver(resize);observer.observe(stage);resize();
  return {
    setSelected(index){options.selected=index;if(down)return;select(Math.max(0,index));targetX=centers[selected];if(reduced){x=targetX;vx=0;}wake();},
    destroy(){abort.abort();observer.disconnect();cancelAnimationFrame(frame);if(gl){gl.deleteTexture(texture);gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext();}}
  };
}

