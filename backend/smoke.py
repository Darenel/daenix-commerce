import json, os, urllib.request, urllib.error, uuid, time
def call(path, body=None, key=None, token=None):
    headers={"Accept":"application/json"}
    if body is not None: headers["Content-Type"]="application/json"
    if key: headers["Idempotency-Key"]=key
    if token: headers["Authorization"]="Bearer "+token
    req=urllib.request.Request(BASE+path, data=None if body is None else json.dumps(body).encode(),headers=headers)
    with urllib.request.urlopen(req,timeout=10) as res:
        return json.load(res)
def wait(fn, seconds=60):
    end=time.monotonic()+seconds
    while time.monotonic()<end:
        try:
            value=fn()
            if value: return value
        except (urllib.error.URLError, TimeoutError): pass
        time.sleep(2)
    raise AssertionError("Timed out waiting for backend state")
BASE=os.environ.get("COMMERCE_API_BASE", "http://localhost:8085/api/v1")
products=wait(lambda:call("/products"))
p=next(p for p in products if p["stock"]>0)
key=str(uuid.uuid4())
payload={"customer":"DEMO smoke test","productId":p["id"],"quantity":1}
order=call("/orders",payload,key)
assert call("/orders",payload,key)["id"]==order["id"]
def confirmed():
    result=call("/orders/"+order["id"])
    return result if result["status"]!="PENDING" else None
order=wait(confirmed)
assert order["status"]=="CONFIRMED",order
assert call("/orders/"+order["id"]+"/simulated-payment",{})["status"]=="PAID"
assert call("/orders/"+order["id"]+"/simulated-payment",{})["status"]=="PAID"
wait(lambda:any(n["orderId"]==order["id"] and n["status"]=="PAID" for n in call("/notifications?limit=100")))
assert next(x for x in call("/products") if x["id"]==p["id"])["stock"]==p["stock"]-1
detail=call("/orders/"+order["id"]+"/detail")
assert detail["order"]["id"]==order["id"] and detail["order"]["status"]=="PAID"
assert detail["productState"]=="AVAILABLE" and detail["product"]["id"]==p["id"]
print("PASS: reactive order detail, inventory reservation, idempotent order and simulated payment, Kafka notifications")
