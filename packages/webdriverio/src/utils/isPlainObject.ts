/**
 * check if a value is a plain object, e.g. an object literal or one created through
 * `Object.create(null)`, but no array, class instance or other built-in object
 * @param  value  value to check
 * @return        true if the value is a plain object
 */
export function isPlainObject<Value = unknown> (value: unknown): value is Record<PropertyKey, Value> {
    if (typeof value !== 'object' || value === null) {
        return false
    }

    const prototype = Object.getPrototypeOf(value)
    return (
        (prototype === null || prototype === Object.prototype || Object.getPrototypeOf(prototype) === null) &&
        !(Symbol.toStringTag in value) &&
        !(Symbol.iterator in value)
    )
}
