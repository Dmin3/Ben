import type { NextRequest } from "next/server";
import { body, operator, endpoint, uuid } from "@/lib/operations/core";
import { attach, publish, publication } from "@/lib/orders/management";
export async function POST(req:NextRequest,{params}:{params:Promise<{id:string}>}){
  return endpoint(async()=>{
    const actor=await operator(req);
    const id=uuid((await params).id);
    return attach(req,id,actor);
  },201);
}
export async function PATCH(req:NextRequest,{params}:{params:Promise<{id:string}>}){
  return endpoint(async()=>{
    const actor=await operator(req);
    const id=uuid((await params).id);
    return publish(id,actor,await body(req,publication));
  },200);
}
