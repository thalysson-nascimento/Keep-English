export function looksPortuguese(value: string): boolean {
  return (
    /[ãõçáéíóúâêôà]/i.test(value) ||
    /(ção|ções|são|dade|mente|agem|ável|ível|inho|inha)$/i.test(value) ||
    /(^|\s)(eu|você|vocês|ele|ela|nós|eles|elas|uma|umas|uns|não|muito|muita|meu|minha|seu|sua|de|do|da|dos|das|que|com|para|por|mas|está|estão|são|foi|tem|têm)(?=\s|$)/i.test(
      value,
    )
  );
}
