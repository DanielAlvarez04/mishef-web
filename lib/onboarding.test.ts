import {
  resolveBusinessTypeInput,
  searchBusinessTypes,
} from "./business-types"
import { posServiceChips } from "./service-types"

describe("searchBusinessTypes", () => {
  it("muestra primero la coincidencia exacta y luego su categoría", () => {
    const sections = searchBusinessTypes("restaurante")

    expect(sections[0].label).toBe("Coincidencias exactas")
    expect(sections[0].items.map((item) => item.label)).toEqual([
      "Restaurante",
    ])
    expect(sections[1].label).toBe(
      "Restaurantes y establecimientos de servicio"
    )
    expect(sections[1].items.map((item) => item.label)).toContain("Taquería")
    expect(sections[1].items.map((item) => item.label)).not.toContain(
      "Restaurante"
    )
  })

  it("busca por nombre de categoría e incluye sus tipos", () => {
    const sections = searchBusinessTypes("panadería y repostería")

    expect(sections[0].label).toBe("Panadería y repostería")
    expect(sections[0].items.map((item) => item.label)).toEqual(
      expect.arrayContaining(["Panadería", "Pastelería", "Chocolatería"])
    )
  })

  it("ofrece Otro cuando no hay coincidencias", () => {
    const sections = searchBusinessTypes("food truck")

    expect(sections).toHaveLength(1)
    expect(sections[0].label).toBe("Otros")
    expect(sections[0].items[0].value).toBe("otro")
  })
})

describe("resolveBusinessTypeInput", () => {
  it("resuelve un tipo conocido ignorando acentos", () => {
    expect(resolveBusinessTypeInput("taqueria")).toBe("taquería")
  })

  it("manda a Otro lo que no está en el catálogo", () => {
    expect(resolveBusinessTypeInput("food truck")).toBe("otro")
  })

  it("conserva el tipo seleccionado si el texto está vacío", () => {
    expect(resolveBusinessTypeInput("", "cafetería")).toBe("cafetería")
  })
})

describe("posServiceChips", () => {
  it("solo devuelve los chips de los servicios seleccionados", () => {
    const chips = posServiceChips([
      "servicio en mesa",
      "drive-thru",
      "entrega a domicilio propia",
      "venta en línea",
    ])

    expect(chips.map((chip) => chip.label)).toEqual(["Mesa", "Drive-Thru"])
  })

  it("incluye Mesa, Mostrador, Drive-Thru y Para llevar cuando no hay configuración", () => {
    const chips = posServiceChips([])

    expect(chips.map((chip) => chip.label)).toEqual([
      "Mesa",
      "Mostrador",
      "Drive-Thru",
      "Para llevar",
    ])
  })
})
