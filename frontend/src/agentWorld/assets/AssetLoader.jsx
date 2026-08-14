import { Component } from 'react';
import { Html, useGLTF } from '@react-three/drei';
import { getAgentWorldAsset } from './assetManifest.js';
import { listRuntimeAssetUrls } from './assetUtils.js';

export function useProductionAsset(assetKey){const asset=getAgentWorldAsset(assetKey);if(!asset)throw new Error(`Unknown Agent World asset: ${assetKey}`);const gltf=useGLTF(asset.url);return {asset,gltf};}
export function preloadAgentWorldAssets(){for(const url of listRuntimeAssetUrls())useGLTF.preload(url);}

export function AssetLoadingState(){return <Html center><div className="agent-world-asset-loading"><span>Preparing spatial headquarters</span></div></Html>;}

export class AssetErrorBoundary extends Component{
  constructor(props){super(props);this.state={error:null};}
  static getDerivedStateFromError(error){return{error};}
  componentDidCatch(error){console.error('Agent World production asset failed to load',error);}
  render(){if(this.state.error)return <Html center><div className="agent-world-asset-error" role="alert"><strong>Production asset unavailable</strong><span>{this.state.error.message}</span></div></Html>;return this.props.children;}
}
