Shader "Tour/Halo" {
    SubShader {
        Tags { "Queue"="Transparent" }
        Pass {
            ZWrite Off
            Cull Off
            Blend One One
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            float4 _TimeLight;
            struct Pixel { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; float strength : TEXCOORD1; };
            Pixel vert(float4 vertex : POSITION, float2 uv : TEXCOORD0) {
                Pixel o;
                o.pos = UnityObjectToClipPos(vertex);
                float t = o.pos.w;
                float size = clamp(2.65 * UNITY_MATRIX_P._m00 * _ScreenParams.x / max(.5,t), 11.,275.);
                o.pos.xy += uv * size * t / _ScreenParams.xy;
                o.uv = uv;
                o.strength = smoothstep(.2,1.25,t) * (1.-smoothstep(85.,250.,t));
                return o;
            }
            float4 frag(Pixel i) : SV_Target {
                float r = dot(i.uv,i.uv);
                return float4(float3(1,.555,.15)*i.strength*_TimeLight.z*(exp(-5*r)*.28+exp(-38*r)*.67),0);
            }
            ENDCG
        }
    }
}
