# Graphics skills: highest-value takeaways

1. Color maps are sRGB. Data maps (roughness, normal, ao) are NoColorSpace, assigned directly because the empty string is falsy.
2. NeutralToneMapping at exposure about 1.0. ACES dulls kids' colors.
3. One hemisphere light plus one sun. One shadow caster. PCFShadowMap at 1024.
4. Contact shadows are one shared radial blob, not SSAO.
5. Fog hex matches the sky-dome horizon. The dome is unfogged and untone-mapped.
6. Terrain is one heightfield with vertex colors before any splat map.
7. Repeated props are one InstancedMesh, white material, plus or minus 6 percent color, never scaled to 0.
8. Cluster into groves. Cull small things first.
9. Re-bucket near, mid, and far every few hundred milliseconds, not every frame.
10. Prefer Meshopt. Keep prop textures at 512.
11. Vendor CC0 files and credit them. Give every load a timeout and a fallback.
12. Restyle imports to Lambert. NearestFilter on tiny palette atlases.
13. No three.js Water or live Sky. Use a painted gradient dome.
14. Water is a Phong plane with depth-tinted vertex colors and one scrolling normal map.
15. On a boat camera, look down, keep the sun off the bow, and stay above the water.
