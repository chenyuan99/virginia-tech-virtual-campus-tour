Shader "Tour/Campus"
{
    Properties {
        _Tint ("Shared tint", Color) = (1,1,1,1)
        _Kind ("Layer", Float) = 0
        _Depth ("Depth comparison", Float) = 4
        _North ("North shadows", 2D) = "black" {}
        _South ("South shadows", 2D) = "black" {}
        _Pools ("Lamp light", 2D) = "black" {}
    }
    SubShader {
        Pass {
            Cull Off
            ZTest [_Depth]
            CGPROGRAM
            #pragma target 3.5
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            float4 _TimeLight, _Weather, _Cover, _Season[22];
            float4 _Tint;
            float _Kind;
            sampler2D _North, _South, _Pools;
            struct Vertex {
                float4 vertex : POSITION;
                float4 color : COLOR;
                float4 codes : TEXCOORD0;
            };
            struct Pixel {
                float4 pos : SV_POSITION;
                float4 tint : TEXCOORD2;
                float3 site : TEXCOORD0;
                float2 detail : TEXCOORD1;
            };
            Pixel vert(Vertex v) {
                Pixel o;
                float3 codes = round(v.codes.xyz * 255);
                float4 season = _Season[(int)codes.x];
                float gain = codes.x <= 3 ? 1 : codes.y / 192;
                o.tint = v.color;
                if (codes.x > 0 && _Season[0].w > 0)
                    o.tint.rgb = saturate(lerp(season.rgb * gain, v.color.rgb, saturate(season.w)));
                o.tint.rgb *= _Tint.rgb;
                o.pos = UnityObjectToClipPos(v.vertex);
                if (season.w < 0) o.pos = float4(2, 2, 2, 1);
                o.site = mul(unity_ObjectToWorld, v.vertex).xzy;
                o.detail = float2(o.pos.w, codes.z);
                return o;
            }

            // Match the stylized lighting in web/world.js. The PNG textures
            // loaded by Unity start at the bottom. The raw lamp bytes do not.
            float hash(float2 q){ float3 p=frac(q.xyx*.1031);p+=dot(p,p.yzx+33.33);return frac((p.x+p.y)*p.z); }
            // The same clumps persist during a thaw because the noise is anchored
            // in world coordinates. Darker hollows keep the last patches of snow.
            float clumps(float2 p) {
              float2 i=floor(p), f=frac(p);
              f=f*f*(3.-2.*f);
              return lerp(lerp(hash(i),hash(i+float2(1.,0.)),f.x),
                         lerp(hash(i+float2(0.,1.)),hash(i+float2(1.,1.)),f.x),f.y);
            }
            float4 frag(Pixel input) : SV_Target {
             float3 site = input.site, color = input.tint.rgb;
             float power = round(input.tint.a * 255);
             float depth = input.detail.x, cover = input.detail.y;
             float layer = _Kind;
             float3 timeLight = _TimeLight.xyz, weatherLight = _Weather.xyz, snowPack = _Cover.xyz;
             float leafLoss = _TimeLight.w;
             float3 c=color;
             if (cover>.5) {
               bool canopy=cover>2.5;
               float amount=canopy?snowPack.y:cover<1.5?snowPack.x:snowPack.z;
               if(amount>0.){
                 float2 s=site.xy+site.z*float2(.33,.21);
                 float patchiness=clumps(s*.28)*.57+clumps(s*.94)*.29+clumps(s*3.8)*.14;
                 float threshold=clamp((patchiness-.5)*1.38+.5,.04,.96);
                 float mask=smoothstep(threshold-.095,threshold+.095,amount*1.12-.06);
                 float slope=canopy?cover/255.:1.;
                 float3 snow=float3(.865,.918,.97)*(.91+.12*patchiness);
                 c=lerp(c,snow,mask*slope);
               }
             }
             float night=timeLight.x,amber=timeLight.y,lit=timeLight.z;
             float overcast=weatherLight.x,mist=weatherLight.y,storm=weatherLight.z;
             float pool=0.;
             if(layer==1.||layer==4.){
               float2 uvSouth=float2(site.x+1024.,-site.y-210.)/float2(1536.,1024.);
               float2 shadows=tex2D(_North,float2(.5+site.x/640.,.5+site.y/420.)).rg;
               if(layer==4.)shadows=site.y> -210.?float2(0.,0.):tex2D(_South,float2(uvSouth.x,1.-uvSouth.y)).rg;
               float sh=lerp(shadows.r,shadows.g,leafLoss);
               c*=1.-sh*float3(.48,.42,.26)*(1.-.91*night)*(1.-.85*overcast);
               float2 uv=layer==4.?float2(uvSouth.x,(1008.+uvSouth.y*1024.)/2032.):float2(.5+site.x/640.,(210.-site.y)*2.4/2032.);
               pool=tex2D(_Pools,uv).r;
               if(layer==4.&&site.y> -210.)pool=0.;
               float grit=(hash(floor(site.xy*24.))-.5)*.078+(hash(floor(site.xy*5.))-.5)*.042;
               c+=grit*(1.-smoothstep(12.,72.,depth));
             }else if((layer==0.||layer==3.) && c.r>c.b&&abs(c.r-c.g)<.115&&c.g>.25){
               float2 uv=float2(site.x+site.y,site.z)*float2(1.05,2.2);
               uv.x+=.5*(2.*frac(floor(uv.y)*.5));
               c+=.062*(hash(floor(uv))-.5)*(1.-smoothstep(38.,135.,depth));
             }
             // Preserve the value differences in the Blender palette under moonlight.
             float3 dusk=c*float3(1.1,.72,.54)+float3(.06,.005,.028);
             float3 moon=c*float3(.19,.27,.46)+float3(.019,.029,.087);
             c=lerp(lerp(c,dusk,amber),moon,night);
             c=lerp(c,c*float3(.73,.81,.89),overcast*(1.-night*.72))*(1.-storm*.22);
             c+=lit*pool*float3(.63,.396,.134);
             if(power>250.){
               c=lerp(c,float3(1.,.995,.82),lit);
             }else if(power>=169.){
               float warmth=(power-170.)/72.;
               float3 window=float3(.99,.62+.261*warmth,.255+.34*warmth);
               c=lerp(c,window,lit*(.57+.43*warmth));
             }else if(power>127.){
               // Keep colors visible under the sports floodlights and indoor fixtures.
               c=lerp(c,color,lit*(.42+(power-128.)*.013));
             }else if(power>0.&&layer==3.){
               c+=lit*power*.0048*float3(1.,.65,.29);
             }else if(power>0.){
               // Evaluate the uplights across the stone so large faces have no diagonal seams.
               float dx=(site.x+2.)/9.,dz=(site.z-7.)/6.;
               float wash=site.x>160. ? 26.+49.*exp(-dz*dz) :
                 (31.+49.*exp(-dx*dx)+26.*pow(abs(cos((site.x+2.)*.41)),4.))*
                 clamp(1.45-(site.y-143.)/20.,.1,1.)*(.72+.28*cos(site.z*.24));
               c+=lit*wash*.0048*float3(1.,.65,.29);
             }
             float fog=layer==2.?lerp(.35,1.,mist):1.-exp(-(.0000036+.00008*mist*mist)*depth*depth);
             float3 air=lerp(lerp(float3(.98,.859,.706),float3(.995,.51,.32),amber),float3(.101,.144,.284),night);
             float3 haze=lerp(lerp(float3(.84,.86,.87),float3(.51,.57,.64),storm),float3(.2,.24,.33),night);
             return float4(lerp(c,lerp(air,haze,overcast),min(.78+.21*mist,fog)),1.);
            }
            ENDCG
        }
    }
}
