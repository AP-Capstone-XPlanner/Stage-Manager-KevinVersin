package stage_manager.demo;

public class Prop {
    // 1. 私有属性 (Encapsulation)
    private String name;
    private double x;
    private double y;
    private double z;

    // 2. 构造函数 (Constructor)
    public Prop(String name, double x, double y, double z) {
        this.name = name;
        this.x = x;
        this.y = y;
        this.z = z;
    }

    // 3. Getter 和 Setter 方法 (Accessor & Mutator)
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public double getX() { return x; }
    public void setX(double x) { this.x = x; }

    public double getY() { return y; }
    public void setY(double y) { this.y = y; }

    public double getZ() { return z; }
    public void setZ(double z) { this.z = z; }
}
