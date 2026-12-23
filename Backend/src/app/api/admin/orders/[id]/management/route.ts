import type { NextRequest } from "next/server";
import { body, operator, endpoint, uuid } from "@/lib/operations/core";
import { manage, managementPatch } from "@/lib/orders/management";
export async function PATCH(req:NextRequest,{params}:{params:Promise<{id:string}>}){
  return endpoint(async()=>{
    const actor=await operator(req);
    const id=uuid((await params).id);
    return manage(id,actor,await body(req,managementPatch));
  },200);
}
