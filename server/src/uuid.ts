export function isUuid(_value:unknown):_value is string {
  return typeof _value==="string" && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(_value);
}
