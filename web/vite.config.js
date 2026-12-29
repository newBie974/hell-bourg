// NOHMR=1 : serveur sans rechargement a chaud (captures stables pendant que d'autres fichiers changent)
export default { server: { hmr: process.env.NOHMR ? false : undefined }, build: { chunkSizeWarningLimit: 2000 } };
