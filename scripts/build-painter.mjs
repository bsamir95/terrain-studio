import {cp,rm,mkdir} from 'node:fs/promises';
const out=new URL('../dist/',import.meta.url);await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});await cp(new URL('../painter/',import.meta.url),out,{recursive:true});console.log('Static painter build: dist/');
