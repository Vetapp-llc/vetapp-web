import assert from "node:assert/strict";
import test from "node:test";
import { saveSession } from "../src/lib/utils/session";
import { changeBranch, readBranch, readBranchId } from "../src/lib/hooks/useBranch";

function storage() {
  const values = new Map<string,string>();
  return {
    getItem: (k:string)=>values.get(k) ?? null,
    setItem: (k:string,v:string)=>values.set(k,v),
    removeItem: (k:string)=>values.delete(k),
  };
}
test("new tabs inherit the login choice while open visits keep their branch", () => {
  const first=storage();
  Object.assign(globalThis,{window:new EventTarget(), localStorage:storage(), sessionStorage:first});
  const session={user:{id:5},expiresAt:50000,clinic:{zip:"a",groupId:"2",companyName:"Demo"}};
  saveSession(session);
  changeBranch("ცენტრი",3);
  Object.assign(globalThis,{sessionStorage:storage()});
  assert.equal(readBranchId(),"3");
  assert.equal(readBranch(),"ცენტრი");
  changeBranch("West",4);
  Object.assign(globalThis,{sessionStorage:first});
  assert.equal(readBranch(),"ცენტრი");
  Object.assign(globalThis,{sessionStorage:storage()});
  assert.equal(readBranch(),"West");
  saveSession({...session,expiresAt:60000});
  Object.assign(globalThis,{sessionStorage:storage()});
  assert.equal(readBranch(),"");
  assert.equal(readBranchId(),null);
});
