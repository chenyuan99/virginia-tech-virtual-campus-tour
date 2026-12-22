using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;

namespace Tour
{
    public static class CampusBuild
    {
        const string Folder = "Assets/Generated";
        const string ScenePath = Folder + "/Tour.unity";
        const string MeshPath = Folder + "/Geometry.asset";

        [Serializable]
        class InputData
        {
            public Section[] parts;
            public Stop[] stops;
            public Vector3[] lamps;
            public int width, height;
        }

        static Texture2D Texture(string file, int width = 0, int height = 0)
        {
            byte[] bytes = File.ReadAllBytes("Source/" + file);
            var tex = new Texture2D(width > 0 ? width : 2, height > 0 ? height : 2,
                                    width > 0 ? TextureFormat.R8 : TextureFormat.RGBA32, false, true);
            if (width > 0)
            {
                tex.LoadRawTextureData(bytes);
                tex.Apply(false);
            }
            else if (!tex.LoadImage(bytes))
                throw new InvalidDataException(file);
            tex.wrapMode = TextureWrapMode.Clamp;
            tex.filterMode = FilterMode.Bilinear;
            AssetDatabase.CreateAsset(tex, Folder + "/" + file + ".asset");
            return tex;
        }

        static Mesh MakeMesh(Section section, byte[] vertices)
        {
            var mesh = new Mesh { name = "Section " + section.first };
            int n = section.size;
            mesh.SetVertexBufferParams(
                n, new VertexAttributeDescriptor(VertexAttribute.Position, VertexAttributeFormat.Float32, 3),
                new VertexAttributeDescriptor(VertexAttribute.Color, VertexAttributeFormat.UNorm8, 4),
                new VertexAttributeDescriptor(VertexAttribute.TexCoord0, VertexAttributeFormat.UNorm8, 4));
            mesh.SetVertexBufferData(vertices, section.first * 20, 0, n * 20);
            mesh.indexFormat = n > 65535 ? IndexFormat.UInt32 : IndexFormat.UInt16;
            int[] indices = new int[n];
            for (int i = 0; i < n; i++)
                indices[i] = i;
            mesh.SetIndices(indices, MeshTopology.Triangles, 0);
            mesh.RecalculateBounds();
            if (mesh.vertexCount != n || mesh.GetIndexCount(0) != n)
                throw new InvalidDataException(mesh.name);
            if (section.first == 0)
                AssetDatabase.CreateAsset(mesh, MeshPath);
            else
                AssetDatabase.AddObjectToAsset(mesh, MeshPath);
            return mesh;
        }

        static MeshRenderer Place(Transform parent, Mesh mesh, Material material)
        {
            var go = new GameObject(mesh.name);
            go.transform.SetParent(parent, false);
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            var renderer = go.AddComponent<MeshRenderer>();
            renderer.sharedMaterial = material;
            renderer.shadowCastingMode = ShadowCastingMode.Off;
            renderer.receiveShadows = false;
            renderer.lightProbeUsage = LightProbeUsage.Off;
            renderer.reflectionProbeUsage = ReflectionProbeUsage.Off;
            return renderer;
        }

        static void Lamps(Transform parent, Vector3[] lamps)
        {
            var mesh = new Mesh { name = "Lamp halos" };
            var vertices = new Vector3[lamps.Length * 4];
            var uv = new Vector2[vertices.Length];
            var indices = new int[lamps.Length * 6];
            int[] quad = { 0, 1, 2, 2, 1, 3 };
            for (int i = 0; i < lamps.Length; i++)
            {
                for (int j = 0; j < 4; j++)
                {
                    vertices[4 * i + j] = lamps[i];
                    uv[4 * i + j] = new Vector2((j & 1) * 2 - 1, (j & 2) - 1);
                }
                for (int j = 0; j < 6; j++)
                    indices[6 * i + j] = 4 * i + quad[j];
            }
            mesh.vertices = vertices;
            mesh.uv = uv;
            mesh.triangles = indices;
            AssetDatabase.AddObjectToAsset(mesh, MeshPath);
            var glow = new Material(Shader.Find("Tour/Halo"));
            AssetDatabase.CreateAsset(glow, Folder + "/Halo.mat");
            Place(parent, mesh, glow);
        }

        [MenuItem("Tour/Import campus")]
        public static void Import()
        {
            if (!File.Exists("Source/info.json"))
                throw new FileNotFoundException("Run node unity/prepare.cjs first");
            if (!Application.isBatchMode && !EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())
                return;
            var data = JsonUtility.FromJson<InputData>(File.ReadAllText("Source/info.json"));
            var vertices = File.ReadAllBytes("Source/vertices.bin");
            PlayerSettings.colorSpace = ColorSpace.Gamma;
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            if (!AssetDatabase.IsValidFolder(Folder))
                AssetDatabase.CreateFolder("Assets", "Generated");
            // Rebuild only this importer's generated files. Keep user scenes elsewhere.
            if (File.Exists(MeshPath))
                AssetDatabase.DeleteAsset(MeshPath);
            var north = Texture("shade.png");
            var south = Texture("south.png");
            var pools = Texture("pools.bin", data.width, data.height);
            string[] names = { "North", "North ground", "Horizon", "South", "South ground" };
            var materials = new Material[names.Length];
            var root = new GameObject("Campus");
            var layers = new Transform[names.Length];
            for (int i = 0; i < names.Length; i++)
            {
                var mat = new Material(Shader.Find("Tour/Campus"));
                mat.SetFloat("_Kind", i);
                mat.SetTexture("_North", north);
                mat.SetTexture("_South", south);
                mat.SetTexture("_Pools", pools);
                mat.renderQueue = i == 1 ? 1997 : i == 4 ? 1998 : 2000;
                mat.SetInt("_Depth",
                           (int)(i == 1 || i == 4 ? CompareFunction.Always : CompareFunction.LessEqual));
                AssetDatabase.CreateAsset(mat, Folder + "/" + names[i] + ".mat");
                materials[i] = mat;
                layers[i] = new GameObject(names[i]).transform;
                layers[i].SetParent(root.transform, false);
            }
            foreach (Section part in data.parts)
                part.renderer = Place(layers[part.kind], MakeMesh(part, vertices), materials[part.kind]);
            Lamps(root.transform, data.lamps);
            AssetDatabase.SaveAssets();
            if (ShaderUtil.ShaderHasError(materials[0].shader) ||
                ShaderUtil.ShaderHasError(Shader.Find("Tour/Halo")))
                throw new InvalidOperationException("Check campus shader errors in the Console");
            PrefabUtility.SaveAsPrefabAssetAndConnect(root, Folder + "/Campus.prefab",
                                                      InteractionMode.AutomatedAction);
            var eye = new GameObject("Tour camera").AddComponent<Camera>();
            eye.tag = "MainCamera";
            eye.clearFlags = CameraClearFlags.SolidColor;
            eye.backgroundColor = new Color(.46f, .72f, .9f, 0);
            eye.allowHDR = false;
            eye.nearClipPlane = .09f;
            eye.farClipPlane = 1385;
            eye.transform.SetPositionAndRotation(new Vector3(-2, 2.04f, 10), Quaternion.Euler(-7.56f, 0, 0));
            var tour = eye.gameObject.AddComponent<CampusTour>();
            tour.parts = data.parts;
            tour.stops = data.stops;
            tour.guestMaterial = materials[3];
            if (!EditorSceneManager.SaveScene(scene, ScenePath))
                throw new IOException("Cannot save tour scene");
            Debug.Log($"Campus imported: {vertices.Length/60} triangles, {data.stops.Length} stops");
        }

        [MenuItem("Tour/Build web preview")]
        public static void Build()
        {
            if (!BuildPipeline.IsBuildTargetSupported(BuildTargetGroup.WebGL, BuildTarget.WebGL))
                throw new InvalidOperationException("Install Web Build Support for this editor");
            if (!File.Exists(ScenePath))
                Import();
            if (!File.Exists(ScenePath))
                throw new InvalidOperationException("Import the campus first");
            if (!Application.isBatchMode && !EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())
                return;
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
            PlayerSettings.WebGL.nameFilesAsHashes = false;
            BuildReport report = BuildPipeline.BuildPlayer(
                new BuildPlayerOptions { scenes = new[] { ScenePath }, locationPathName = "Builds/Campus",
                                         target = BuildTarget.WebGL });
            if (report.summary.result != BuildResult.Succeeded)
                throw new Exception("Unity Web build failed");
        }
    }
}
