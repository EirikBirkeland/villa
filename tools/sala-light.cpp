// Offline diffuse visibility and soft shadows for the sala. Metres, Y up.
// g++ -O3 -fopenmp -std=c++17 tools/sala-light.cpp -o /tmp/sala-light
// CHROME=/path/to/chrome node tools/sala-geometry.mjs http://localhost:8091/villa/ /tmp/sala.mesh
// /tmp/sala-light /tmp/sala.mesh assets/sala-light.bin
#include <algorithm>
#include <array>
#include <cmath>
#include <fstream>
#include <vector>
using namespace std;

struct Vec {
	float x,y,z;
	float operator[](int axis) const { return axis==0 ? x : axis==1 ? y : z; }
	Vec operator+(Vec b) const { return {x+b.x,y+b.y,z+b.z}; }
	Vec operator-(Vec b) const { return {x-b.x,y-b.y,z-b.z}; }
	Vec operator*(float b) const { return {x*b,y*b,z*b}; }
	float dot(Vec b) const { return x*b.x+y*b.y+z*b.z; }
	Vec cross(Vec b) const { return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x}; }
	Vec unit() const { return *this * (1/sqrt(max(1e-16f,dot(*this)))); }
};
struct Vertex { Vec p,n,albedo; };
struct Face { Vec a,b,c,centre,albedo; };
struct Bounds {
	Vec lo{99,99,99},hi{-99,-99,-99};
	int begin,end,left=-1,right=-1;
	void include(Vec p) {
		lo={min(lo.x,p.x),min(lo.y,p.y),min(lo.z,p.z)};
		hi={max(hi.x,p.x),max(hi.y,p.y),max(hi.z,p.z)};
	}
	bool intersects(Vec origin, Vec inv,float limit) const {
		float near=0;
		for (int i=0;i<3;i++) {
			float a=(lo[i]-origin[i])*inv[i], b=(hi[i]-origin[i])*inv[i];
			near=max(near,min(a,b));
			limit=min(limit,max(a,b));
		}
		return near<=limit;
	}
};
vector<Face> faces;
vector<Bounds> nodes;
int partitionFaces(int begin,int end) {
	Bounds box;
	box.begin=begin;
	box.end=end;
	for(int i=begin;i<end;i++){
		const auto& face=faces[i];
		box.include(face.a);
		box.include(face.b);
		box.include(face.c);
	}
	if(end-begin>6){
		Vec d=box.hi-box.lo;
		int axis=d.x>d.y ? 0 : 1;
		if(d.z>d[axis]) axis=2;
		int mid=(begin+end)/2;
		nth_element(faces.begin()+begin,faces.begin()+mid,faces.begin()+end,
			[axis](const Face& a,const Face& b){return a.centre[axis]<b.centre[axis];});
		box.left=partitionFaces(begin,mid);
		box.right=partitionFaces(mid,end);
	}
	nodes.push_back(box);
	return nodes.size()-1;
}

struct Ray {
	Vec origin,dir,inv;
	float limit;
	int hit=-1;
	Ray(Vec p,Vec d,float length):origin(p),dir(d),inv{1/d.x,1/d.y,1/d.z},limit(length){}
	void trace(int index,bool shadow=false) {
		const auto& node=nodes[index];
		if(!node.intersects(origin,inv,limit)) return;
		if(node.left>=0){
			trace(node.left,shadow);
			if(!shadow || hit<0) trace(node.right,shadow);
			return;
		}
		for(int i=node.begin;i<node.end;i++){
			const auto& f=faces[i];
			Vec e=f.b-f.a,g=f.c-f.a;
			Vec h=dir.cross(g),s=origin-f.a;
			float det=e.dot(h);
			if(abs(det)<1e-12f) continue;
			float u=s.dot(h)/det;
			if(u<0 || u>1) continue;
			Vec q=s.cross(e);
			float v=dir.dot(q)/det;
			if(v<0 || u+v>1) continue;
			float distance=g.dot(q)/det;
			if(distance>.00008f && distance<limit) {
				hit=i;
				limit=distance;
				if(shadow) return;
			}
		}
	}
};

using Sample=array<unsigned char,4>;
Sample shade(const Vertex& vertex,int root){
	const Vec normal=vertex.n.unit();
	if(normal.dot(normal)<.5f) return {200,200,200,255};
	const Vec origin=vertex.p+normal*.00035f;
	const Vec tangent=normal.cross(abs(normal.y)<.9f ? Vec{0,1,0} : Vec{1,0,0}).unit();
	const Vec bitangent=normal.cross(tangent);
	Vec light{};
	const Vec white{1,1,1};
	const int samples=192;
	// Cosine-weighted hemisphere. Close blockers absorb most of the
	// skylight. Retain a little of their colour as diffuse interreflection.
	for(int i=0;i<samples;i++){
		float r=sqrt((i+.5f)/samples), a=i*2.39996323f;
		Vec dir=normal*sqrt(1-r*r)+(tangent*cos(a)+bitangent*sin(a))*r;
		Ray ray(origin,dir,1.6f);
		ray.trace(root);
		if(ray.hit<0) light=light+white;
		else {
			float blocked=1/(1+ray.limit*1.9f);
			const Vec bounce=faces[ray.hit].albedo*.16f;
			light=light+white*(1-.98f*blocked)+bounce*blocked;
		}
	}
	light=light*(1.f/samples);
	// The widest patch of visible sky is above the pool, under the eaves.
	// Cast a second fan towards that opening for broad, directional shade.
	const int skySamples=64;
	float sky=0;
	for(int i=0;i<skySamples;i++){
		float r=sqrt((i+.5f)/skySamples), a=i*2.39996323f;
		Vec d=Vec{-1,.45f+.33f*r*cos(a),-.42f+.68f*r*sin(a)}.unit();
		float facing=normal.dot(d);
		if(facing<=0) continue;
		Ray ray(origin,d,3.5f);
		ray.trace(root,true);
		if(ray.hit<0) sky+=sqrt(facing);
	}
	light=light*.71f+white*(.49f*sky/skySamples);
	// Sample the disk of the pendant. Store visibility separately so its
	// shadow fades in with the actual light at dusk.
	int visible=0;
	const int lampSamples=64;
	for(int i=0;i<lampSamples;i++){
		float r=.146f*sqrt((i+.5f)/lampSamples),a=i*2.39996323f;
		Vec toLight=Vec{r*cos(a),2.05f,r*sin(a)}-origin;
		if(normal.dot(toLight)<=0) continue;
		Ray ray(origin,toLight,1);
		ray.trace(root,true);
		if(ray.hit<0) visible++;
	}
	auto exposure=[](float v){ return (unsigned char)round(255*pow(clamp(v,0.f,1.f),1.65f)); };
	return {exposure(light.x),exposure(light.y),exposure(light.z),(unsigned char)(255*visible/lampSamples)};
}

int main(int argc,char** argv) {
	if(argc!=3) return 1;
	ifstream file(argv[1],ios::binary);
	int count=0,triangles=0;
	file.read((char*)&count,4);
	file.read((char*)&triangles,4);
	if(!file || count<=0 || triangles<=0) return 2;
	vector<Vertex> vertices(count);
	file.read((char*)vertices.data(),sizeof(Vertex)*count);
	for(int i=0;i<triangles;i++){
		int indices[3];
		if(!file.read((char*)indices,12)) return 3;
		auto a=vertices.at(indices[0]), b=vertices.at(indices[1]), c=vertices.at(indices[2]);
		faces.push_back({a.p,b.p,c.p,(a.p+b.p+c.p)*(1.f/3),a.albedo});
	}
	int root=partitionFaces(0,faces.size());
	vector<Sample> output(count);
	#pragma omp parallel for schedule(dynamic,256)
	for(int i=0;i<count;i++) output[i]=shade(vertices[i],root);
	ofstream out(argv[2],ios::binary);
	out.write((char*)output.data(),count*sizeof(Sample));
	return out ? 0 : 4;
}
