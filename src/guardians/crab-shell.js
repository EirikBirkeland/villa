import { crystalMaterial } from "../spring-crystal.js";

const vertexSource = `
precision highp float;
attribute vec3 position, normal;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 world, worldViewProjection;
uniform vec3 eyePosition;
varying vec3 surface, sight, local, grain;
varying vec2 finish;
void main(){
	gl_Position=worldViewProjection*vec4(position,1.);
	surface=mat3(world)*normal;
	sight=eyePosition-(world*vec4(position,1.)).xyz;
	local=position;
	grain=color.rgb;
	finish=uv;
}`;

// The spring lights the underside of each scale. A cool edge separates the
// silhouette from the villa, even after the lamps go out. Keep these lights
// on the shell so comparing the designs never changes the garden lighting.
const fragmentSource = `
precision highp float;
uniform float time, pulse, fel;
uniform vec3 tint;
varying vec3 surface, sight, local, grain;
varying vec2 finish;
float hash(vec3 p){
	vec3 q=fract(p*vec3(.1031,.103,.0973));
	q+=dot(q,q.yzx+33.33);
	return fract((q.x+q.y)*q.z);
}
float shine(vec3 r,vec3 l,float k){
	return pow(max(0.,dot(r,normalize(l))),k);
}
void main(){
	vec3 N=normalize(surface),V=normalize(sight);
	if(dot(N,V)<0.) N=-N;
	vec3 R=reflect(-V,N);
	float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
	float key=max(0.,dot(N,normalize(vec3(-.55,.87,.6))));
	float side=max(0.,dot(N,normalize(vec3(.81,.42,-.36))));
	float pool=max(0.,dot(N,normalize(vec3(.03,-.93,.35))));
	float fleck=hash(floor(local*230.));
	float gloss=shine(R,vec3(-.53,.88,.8),54.)+.7*shine(R,vec3(.78,.39,.27),96.);
	float a=atan(grain.y,grain.z+.00001), t=finish.y;
	float spiral=sin(a*6.+t*12.)+.28*sin(19.*a-22.*t);
	float flake=.5+.5*cos(89.*t+2.*spiral);
	float whorl=.5+.5*cos(17.*a+3.*spiral+34.*t);
	float light=.118+1.06*key*key+.26*side+.095*pool;
	float k=finish.x;
	vec3 deep=mix(vec3(.008,.046,.066),vec3(.002,.001,.009),fel);
	vec3 shell=mix(vec3(.013,.38,.29),vec3(.008,.37,.56),fel);
	vec3 sky=mix(vec3(.46,.71,1.),vec3(.67,.47,1.),fel);
	vec3 c;
	if(k<-.5){
		c=mix(vec3(.012,.18,.26),vec3(.23,.006,.54),fel)*light;
	}else if(k<1.5){
		float glaze=k<.5?mix(.14,.016,fel):.91;
		float band=.5+.5*cos(t*24.+spiral+.93*sin(4.*a)+.78*sin(5.*local.y));
		// Violet wells up between the ribs and fades to blue on the tips.
		float edge=smoothstep(.08,.59,t+.072*spiral);
		shell=mix(shell,mix(vec3(.36,.009,.79),shell,edge),fel);
		c=mix(deep,shell,glaze*(.33+.44*band+.19*whorl+.13*flake))*light;
		vec3 sheen=mix(tint,k<.5?vec3(.083,.034,.26):vec3(.34,.07,1.1),fel);
		c+=sheen*(.007+.068*pow(whorl,6.)*pow(band,3.))*(.6+flake);
		c+=sheen*(.023*pool+.13*rim+.084*side*side);
		c+=fel*tint*.19*pulse*pow(whorl,26.)*pow(band,14.)*(.4+.6*edge);
		c+=sky*(1.06*gloss+.057*pow(whorl,4.)*key);
	}else if(k<3.5){
		vec3 gold=vec3(.99,.51,.102);
		if(k>2.5)gold=mix(gold,vec3(.135,.006,.39)*(.042+2.01*t*t),fel);
		float fold=.5+.5*cos(12.*R.y+1.9*R.x);
		c=gold*(k<2.5?.91:.32)*(.08+light+.19*flake);
		vec3 glint=mix(vec3(1.,.79,.41),vec3(.31,.18,.76),fel*step(2.5,k));
		c+=glint*(pow(fold,6.)*.43+gloss*2.17+.12*rim);
	}else if(k<4.5){
		c=mix(vec3(.48,.21,.081),vec3(1.66,1.42,.99),.42+.51*t)*light;
		c*=.88+.09*whorl+.06*flake;
		c+=.41*gloss;
	}else if(k<5.5){
		c=deep*(.41+.33*key)+sky*(.32*gloss+.12*rim);
	}else{
		float ripple=.5+.5*sin(12.*t-4.*time);
		c=tint*(1.87+ripple+.31*key)*pulse+vec3(.26)*gloss;
	}
	c*=clamp(.29+.88*grain.x,.46,1.39)*(.91+.18*fleck);
	c+=sky*(.18*side+.071*rim)*(.46+.54*key);
	gl_FragColor=vec4(c,1.);
}`;

export function shellMaterials(scene, fel) {
	const tint = fel ? new BABYLON.Vector3(0.39, 1.9, 0.019) : new BABYLON.Vector3(0.016, 1.48, 1.15);
	const shell = new BABYLON.ShaderMaterial(
		"Lacquer and inlay",
		scene,
		{ vertexSource, fragmentSource },
		{
			attributes: ["position", "normal", "color", "uv"],
			uniforms: ["world", "worldViewProjection", "eyePosition", "pulse", "time", "fel", "tint"],
		}
	);
	shell.backFaceCulling = false;
	shell.setVector3("tint", tint).setFloat("fel", Number(fel));
	shell.onBindObservable.add(() => shell.getEffect().setVector3("eyePosition", scene.activeCamera.globalPosition));
	return { shell, crystal: crystalMaterial(scene, tint) };
}
