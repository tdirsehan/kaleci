// A truncated icosahedron. Ray depth gives the visible panel and its seam.
function football() {
  const v=[[0,0,1],[0,0,-1]], faces=[];
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5-.25;
    v.push([2*Math.cos(a)/Math.sqrt(5),2*Math.sin(a)/Math.sqrt(5),(i%2?1:-1)/Math.sqrt(5)]);
  }
  const near=(a,b)=>a.reduce((s,c,i)=>s+c*b[i],0)>.44;
  for(const a of v)faces.push(a.map(x=>x/.815738));
  for(let i=0;i<12;i++)for(let j=0;j<i;j++)for(let k=0;k<j;k++){
    const a=v[i],b=v[j],c=v[k];
    if(near(a,b)&&near(b,c)&&near(a,c))faces.push(a.map((x,n)=>(x+b[n]+c[n])/1.8944272));
  }
  const cache=new Map();
  function render(frame){
    if(cache.has(frame))return cache.get(frame);
    const tile=document.createElement('canvas'),n=frame===0?320:104;
    tile.width=tile.height=n;
    const ct=tile.getContext('2d'),im=ct.createImageData(n,n),pix=im.data;
    const angle=frame*Math.PI/16-.19,s=Math.sin(angle),c=Math.cos(angle);
    const axes=faces.map(([a,b,d])=>[a*.963+d*.269,b*c-(d*.963-a*.269)*s,b*s+(d*.963-a*.269)*c]);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const X=(2*x+1)/n-1,Y=(2*y+1)/n-1,z2=1-X*X-Y*Y;
      if(z2<=0)continue;
      const Z=Math.sqrt(z2);
      let m=-1,second=-1,face=0;
      for(let i=0;i<axes.length;i++){
        const a=axes[i],d=a[0]*X+a[1]*Y+a[2]*Z;
        if(d>m){second=m;m=d;face=i}else if(d>second)second=d;
      }
      const gap=m-second,black=face<12;
      const seam=.44+.56*Math.min(1,gap/.012);
      const L=.54+.42*Z-.42*Y-.09*X;
      const spec=80*Math.pow(Math.max(0,-.42*X-.69*Y+.59*Z),24)+65*Math.pow(Math.max(0,.67*X-.57*Y+.47*Z),17);
      const detail=(Math.random()-.5)*12+6*Math.sin(1.55*x)*Math.sin(y*1.45);
      const light=seam*(black?12+16*L:215*L)+spec+detail+28*(1-Z)**3;
      const p=4*(x+y*n);
      pix[p]=light-6;pix[p+1]=light+4;pix[p+2]=light+15+10*Y;
      pix[p+3]=255*Math.min(1,z2*n*.32);
    }
    ct.putImageData(im,0,0);cache.set(frame,tile);return tile;
  }
  render(0);
  return phase=>render((Math.round(phase*32)%32+32)%32);
}
