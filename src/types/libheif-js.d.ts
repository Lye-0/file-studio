declare module "libheif-js/wasm-bundle" {
  const libheif: {
    HeifDecoder: new () => {
      decode: (
        bytes: Uint8Array,
      ) => {
        get_width(): number;
        get_height(): number;
        display(
          data: { data: Uint8ClampedArray; width: number; height: number },
          cb: (data: unknown) => void,
        ): void;
        free(): void;
      }[];
    };
  };
  export default libheif;
}
