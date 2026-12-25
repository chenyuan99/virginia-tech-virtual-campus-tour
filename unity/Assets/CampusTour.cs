using System;
using System.Runtime.InteropServices;
using UnityEngine;

namespace Tour
{
    [Serializable]
    public class Stop
    {
        public string name;
        public float x, y, yaw, pitch;
    }

    [Serializable]
    public class Section
    {
        public float x, y, distance;
        public int kind, first, size;
        public MeshRenderer renderer;
    }

    [RequireComponent(typeof(Camera))]
    public sealed class CampusTour : MonoBehaviour
    {
        public Section[] parts;
        public Stop[] stops;
        public Material guestMaterial;
        readonly float[] state = new float[16 + 22 * 4];
        readonly Vector4[] palette = new Vector4[22];
        readonly byte[] guests = new byte[3 * 16 * 36 * 10];
        int version;
        Camera eye;
        Mesh walkers;
        Vector3[] positions;
        Color32[] colors;
        int[] indices;
        Vector2 last = new Vector2(float.PositiveInfinity, 0);

#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")]
        static extern int VT_ReadFrame([In, Out] float[] frame, int floats, [In, Out] byte[] visitors,
                                       int capacity, int previous);
        [DllImport("__Internal")]
        static extern int VT_FrameVersion();
#else
        int stop = -1;
        void Inspect()
        {
            if (Input.GetKeyDown(KeyCode.Tab))
            {
                stop = (stop + 1) % stops.Length;
                Stop s = stops[stop];
                state[0] = s.x;
                state[1] = 2.04f;
                state[2] = s.y;
                state[3] = s.yaw;
                state[4] = s.pitch;
                Debug.Log(s.name);
            }
            if (Input.GetKeyDown(KeyCode.T))
                state[8] = state[6] = 1 - state[6];
            float step = Time.deltaTime * (Input.GetKey(KeyCode.LeftShift) ? 24 : 5);
            int Axis(KeyCode plus, KeyCode minus) =>
                (Input.GetKey(plus) ? 1 : 0) - (Input.GetKey(minus) ? 1 : 0);
            state[3] += Time.deltaTime * Axis(KeyCode.RightArrow, KeyCode.LeftArrow);
            state[4] = Mathf.Clamp(state[4] + Time.deltaTime * Axis(KeyCode.UpArrow, KeyCode.DownArrow), -1.27f,
                                   1.25f);
            Vector3 motion =
                Quaternion.Euler(0, state[3] * Mathf.Rad2Deg, 0) *
                new Vector3(Axis(KeyCode.D, KeyCode.A), Axis(KeyCode.E, KeyCode.Q), Axis(KeyCode.W, KeyCode.S));
            for (int i = 0; i < 3; i++)
                state[i] += step * motion[i];
            float a = eye.aspect;
            state[5] = Mathf.Max(.98f, a * Mathf.Min(1.42f, 1.15f * a));
        }
#endif

        void Awake()
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            WebGLInput.captureAllKeyboardInput = false;
#endif
            eye = GetComponent<Camera>();
            walkers = new Mesh { name = "Walk Together" };
            walkers.MarkDynamic();
            int n = guests.Length / 10;
            positions = new Vector3[n];
            colors = new Color32[n];
            indices = new int[n];
            for (int i = 0; i < n; i++)
                indices[i] = i;
            state[0] = -2;
            state[1] = 2.04f;
            state[2] = 10;
            state[4] = .132f;
            for (int i = 0; i < 22; i++)
                state[19 + i * 4] = 1;
        }

        void Update()
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            int bytes = VT_ReadFrame(state, state.Length, guests, guests.Length, version);
            if (bytes == -1)
                return;
            if (bytes < 0 || bytes % 30 != 0)
                throw new InvalidOperationException("Invalid tour bridge frame");
            version = VT_FrameVersion();
            DrawGuests(bytes / 10);
#else
            Inspect();
#endif
            transform.SetPositionAndRotation(
                new Vector3(state[0], state[1], state[2]),
                Quaternion.Euler(-state[4] * Mathf.Rad2Deg, state[3] * Mathf.Rad2Deg, 0));
            eye.fieldOfView = 2 * Mathf.Atan(1 / state[5]) * Mathf.Rad2Deg;
            Shader.SetGlobalVector("_TimeLight", new Vector4(state[6], state[7], state[8], state[15]));
            Shader.SetGlobalVector("_Weather", new Vector4(state[9], state[10], state[11], 0));
            Shader.SetGlobalVector("_Cover", new Vector4(state[12], state[13], state[14], 0));
            for (int i = 0, j = 16; i < 22; i++, j += 4)
                palette[i] = new Vector4(state[j], state[j + 1], state[j + 2], state[j + 3]);
            Shader.SetGlobalVectorArray("_Season", palette);
            var here = new Vector2(state[0], state[2]);
            if (here == last)
                return;
            last = here;
            foreach (Section part in parts)
            {
                if (part.distance == 0)
                    continue;
                float dx = part.x - here.x, dy = part.y - here.y;
                bool show = dx * dx + dy * dy <= part.distance * part.distance;
                if (part.renderer.enabled != show)
                    part.renderer.enabled = show;
            }
        }

        // Share the animated coats, stride and guest limits from web/walkers.js.
        void DrawGuests(int count)
        {
            walkers.Clear();
            if (count == 0)
                return;
            for (int i = 0, j = 0; i < count; i++, j += 10)
            {
                positions[i] = new Vector3(BitConverter.ToInt16(guests, j) / 32f,
                                           BitConverter.ToInt16(guests, j + 4) / 64f,
                                           BitConverter.ToInt16(guests, j + 2) / 32f - 200);
                colors[i] = new Color32(guests[j + 6], guests[j + 7], guests[j + 8], guests[j + 9]);
            }
            walkers.SetVertices(positions, 0, count);
            walkers.SetColors(colors, 0, count);
            walkers.SetTriangles(indices, 0, count, 0);
        }

        void LateUpdate()
        {
            if (walkers.vertexCount > 0)
                Graphics.DrawMesh(walkers, Matrix4x4.identity, guestMaterial, 0, eye);
        }

        void OnDestroy() { Destroy(walkers); }
    }
}
