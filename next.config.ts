import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A Black Friday acabou: links antigos e anúncios que ainda apontem para a página vão para a home
  async redirects() {
    return [{ source: "/black-friday", destination: "/", permanent: true }];
  },
};

export default nextConfig;
