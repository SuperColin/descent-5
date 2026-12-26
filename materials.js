import * as T from "three";
const loader = new T.TextureLoader();
// Decode the baked maps while the menu is open. Only base color is sRGB.
function load(base, normals, packed, repeat = false) {
  const map = loader.load(base),
    normalMap = loader.load(normals),
    orm = loader.load(packed);
  map.colorSpace = T.SRGBColorSpace;
  for (const t of [map, normalMap, orm]) {
    if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
  }
  return { map, normalMap, roughnessMap: orm, metalnessMap: orm, aoMap: orm };
}
export const metalMaps = load(
  "./steel.png",
  "./steel-normal.png",
  "./steel-orm.png",
);
export const rockMaps = load("./rock.png", "./rock-normal.png", "./rock-orm.png");
export const armorMaps = load(
  "./paint.png",
  "./paint-normal.png",
  "./paint-orm.png",
  true,
);

// View-dependent highlights take their tint and intensity from local illumination.
export function rim(material, strength) {
  material.customProgramCacheKey = () => "grazing-" + strength;
  material.onBeforeCompile = (shader) => {
    // All three scalar maps use the same UV transform and texture. Reuse
    // the roughness fetch and retain Three's indirect specular occlusion.
    const packed =
      material.aoMap &&
      material.aoMap === material.roughnessMap &&
      material.aoMap === material.metalnessMap;
    if (packed)
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <metalnessmap_fragment>",
          "float metalnessFactor=metalness*texelRoughness.b;",
        )
        .replace(
          "#include <aomap_fragment>",
          T.ShaderChunk.aomap_fragment.replace(
            "texture2D( aoMap, vAoMapUv )",
            "texelRoughness",
          ),
        );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <lights_fragment_begin>",
        T.ShaderChunk.lights_fragment_begin.replaceAll(
          "RE_Direct( directLight,",
          "if(directLight.visible && dot(geometryNormal,directLight.direction)>0.) RE_Direct( directLight,",
        ),
      )
      .replace(
        "#include <opaque_fragment>",
        `
 float grazing=pow(1.-saturate(dot(normal,geometryViewDir)),3.6);
 vec3 key=vec3(.018,.056,.099)+min(totalDiffuse+totalSpecular,vec3(.42));
 #ifdef USE_AOMAP
 key*=ambientOcclusion;
 #endif
 outgoingLight+=key*grazing*${strength.toFixed(3)}*(1.-.63*roughnessFactor);
 #include <opaque_fragment>`,
      );
  };
  return material;
}

// Approximate single scattering through a thin, backlit diffuser. The
// optical path is shorter at the edge of a convex core than at its center.
export function diffuser(tint, thickness) {
  const mat = new T.MeshStandardMaterial({
    color: tint,
    roughness: 0.38,
    emissive: tint,
    emissiveIntensity: 0.34,
  });
  mat.customProgramCacheKey = () => "diffuser-" + thickness;
  mat.onBeforeCompile = (shader) => {
    const direct = T.ShaderChunk.lights_fragment_begin.replaceAll(
      "RE_Direct( directLight,",
      `
 scattered+=directLight.color*pow(saturate(dot(geometryViewDir,-normalize(directLight.direction+normal*.32))),3.)*.65;
 RE_Direct( directLight,`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <lights_fragment_begin>",
        "vec3 scattered=vec3(0.);" + direct,
      )
      .replace(
        "#include <opaque_fragment>",
        `
 float path=${thickness.toFixed(3)}*max(.08,dot(normal,geometryViewDir));
 vec3 transmitted=exp(-path*(1.35-diffuseColor.rgb));
 outgoingLight+=diffuseColor.rgb*transmitted*(vec3(1.15)+scattered);
 #include <opaque_fragment>`,
      );
  };
  return mat;
}
