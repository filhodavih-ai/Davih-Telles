class_name PaintCanvas
extends MeshInstance3D
## Uma tela de pintura: um retângulo com uma imagem onde os pincéis carimbam tinta.

var size_m := Vector2(1.0, 0.75)
var res := Vector2i(1024, 768)
var bg_color := Color(0.97, 0.96, 0.92)
var image: Image
var texture: ImageTexture
var dirty := false
var _brush_cache := {}


func setup(p_size: Vector2, p_res: Vector2i, p_bg: Color) -> void:
	size_m = p_size
	res = p_res
	bg_color = p_bg
	var q := QuadMesh.new()
	q.size = size_m
	mesh = q
	image = Image.create(res.x, res.y, false, Image.FORMAT_RGBA8)
	image.fill(bg_color)
	texture = ImageTexture.create_from_image(image)
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = texture
	mat.roughness = 0.85
	material_override = mat


func _process(_delta: float) -> void:
	if dirty:
		texture.update(image)
		dirty = false


func px_per_m() -> float:
	return res.x / size_m.x


## Ponto local (metros, centro da tela) -> pixel da imagem.
func local_to_px(p: Vector3) -> Vector2:
	return Vector2((p.x / size_m.x + 0.5) * res.x, (0.5 - p.y / size_m.y) * res.y)


func px_to_global(px: Vector2) -> Vector3:
	var lp := Vector3((px.x / res.x - 0.5) * size_m.x, (0.5 - px.y / res.y) * size_m.y, 0.0)
	return to_global(lp)


func contains_local(p: Vector3, margin := 0.0) -> bool:
	return absf(p.x) <= size_m.x * 0.5 + margin and absf(p.y) <= size_m.y * 0.5 + margin


func _brush(color: Color, radius_px: int) -> Image:
	var key := "%d_%s" % [radius_px, color.to_html()]
	if _brush_cache.has(key):
		return _brush_cache[key]
	if _brush_cache.size() > 96:
		_brush_cache.clear()
	var d := radius_px * 2 + 1
	var data := PackedByteArray()
	data.resize(d * d * 4)
	var r8 := color.r8
	var g8 := color.g8
	var b8 := color.b8
	var inv := 1.0 / maxf(radius_px, 1)
	for y in d:
		for x in d:
			var dx := (x - radius_px) * inv
			var dy := (y - radius_px) * inv
			var dist := sqrt(dx * dx + dy * dy)
			var a := clampf((1.0 - dist) * 3.0, 0.0, 1.0) * color.a
			var i := (y * d + x) * 4
			data[i] = r8
			data[i + 1] = g8
			data[i + 2] = b8
			data[i + 3] = int(a * 255.0)
	var img := Image.create_from_data(d, d, false, Image.FORMAT_RGBA8, data)
	_brush_cache[key] = img
	return img


func stamp(px: Vector2, color: Color, radius_px: int) -> void:
	radius_px = clampi(radius_px, 1, 120)
	var b := _brush(color, radius_px)
	image.blend_rect(b, Rect2i(0, 0, b.get_width(), b.get_height()),
		Vector2i(roundi(px.x), roundi(px.y)) - Vector2i(radius_px, radius_px))
	dirty = true


func line(a: Vector2, b: Vector2, color: Color, radius_px: int) -> void:
	var dist := a.distance_to(b)
	var step := maxf(1.0, radius_px * 0.3)
	var n := maxi(1, ceili(dist / step))
	for i in range(1, n + 1):
		stamp(a.lerp(b, float(i) / n), color, radius_px)


## Respingo de tinta: mancha central, gotas em volta e escorridos para baixo.
func splat(px: Vector2, color: Color, power: float, rng: RandomNumberGenerator) -> void:
	var base := int(px_per_m() * (0.04 + 0.07 * power))
	stamp(px, color, base)
	for i in 8 + int(power * 10.0):
		var ang := rng.randf() * TAU
		var dist := base * rng.randf_range(0.7, 2.3)
		var p := px + Vector2(cos(ang), sin(ang)) * dist
		var r := maxi(2, int(base * rng.randf_range(0.08, 0.3)))
		line(px.lerp(p, 0.55), p, color, r)
		stamp(p, color, r + 1)
	for i in rng.randi_range(2, 4):
		var x := px.x + rng.randf_range(-base * 0.7, base * 0.7)
		var length := rng.randf_range(base * 0.8, base * 3.5)
		var r := rng.randi_range(3, maxi(4, base / 5))
		line(Vector2(x, px.y), Vector2(x, px.y + length), color, r)
		stamp(Vector2(x, px.y + length), color, r + 2)


func snapshot() -> Image:
	return image.duplicate()


func restore(img: Image) -> void:
	image.copy_from(img)
	dirty = true


func clear() -> void:
	image.fill(bg_color)
	dirty = true
