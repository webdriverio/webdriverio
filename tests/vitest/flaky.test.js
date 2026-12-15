let attempts = 0

test('fails on the first attempt only', () => {
    attempts += 1
    expect(attempts).toBeGreaterThan(1)
})
